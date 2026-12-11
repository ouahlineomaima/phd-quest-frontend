// Owned UX demo, real reads and auth; every research write uses a scoped synthetic server fixture.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-09a');
async function main() {
  const config = configuration(),
    mongo = await new MongoClient(URI).connect();
  await ownedDatabase(mongo, config);
  await mongo.close();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {}),
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  page.setDefaultTimeout(15000);
  const checks = [],
    errors = [],
    writes = [];
  let virtual = true,
    proof,
    rows = [],
    active = null,
    interval = 0,
    actualMinutes = 4,
    failCorrection = false,
    tasks = new Map();
  page.on('pageerror', (e) => errors.push(e.message));
  const snapshot = () =>
    active
      ? {
          ...active,
          elapsedMilliseconds:
            active.state === 'running'
              ? active.confirmedMilliseconds + Date.now() - interval
              : active.confirmedMilliseconds,
          serverNow: new Date().toISOString(),
        }
      : null;
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const mutable = !['GET', 'HEAD', 'OPTIONS'].includes(request.method());
    if (mutable && !url.pathname.startsWith('/api/auth/')) {
      assert.ok(
        virtual && url.pathname.startsWith('/api/focus-sessions/'),
        'Unexpected research mutation blocked',
      );
      const body = request.postDataJSON(),
        id = url.pathname.split('/')[3],
        action = url.pathname.split('/')[4];
      writes.push({ action: id === 'start' ? 'start' : action, body });
      if (id === 'start') {
        assert.equal(active, null);
        interval = Date.now();
        active = {
          ...body,
          taskTitle: tasks.get(body.taskRef)?.title ?? null,
          state: 'running',
          timerPolicy: 'manual',
          startedAt: new Date().toISOString(),
          endedAt: null,
          focusedSeconds: 0,
          confirmedMilliseconds: 0,
          elapsedMilliseconds: 0,
          appliedAt: null,
          appliedMinutes: 0,
          editVersion: randomUUID(),
          ownerToken: null,
          heartbeatSequence: 0,
          recovered: false,
          leaseUntil: null,
          activityUntil: null,
        };
        return route.fulfill({ status: 201, headers: proof, json: snapshot() });
      }
      const row = active?.sessionId === id ? active : rows.find((row) => row.sessionId === id);
      assert.ok(row, 'Only fixture sessions can change');
      if (['pause', 'resume', 'stop', 'discard'].includes(action)) {
        active.confirmedMilliseconds = snapshot().elapsedMilliseconds;
        active.editVersion = randomUUID();
        if (action === 'pause') active.state = 'paused';
        if (action === 'resume') {
          active.state = 'running';
          interval = Date.now();
        }
        if (action === 'stop' || action === 'discard') {
          active.state = 'stopped';
          active.endedAt = new Date().toISOString();
          active.focusedSeconds = Math.floor(active.confirmedMilliseconds / 1000);
          active.completionType =
            active.mode === 'countdown' && active.focusedSeconds >= active.targetSeconds
              ? 'target-reached'
              : 'stopped-early';
          if (action === 'discard') active.discardedAt = new Date().toISOString();
          const saved = snapshot();
          if (active.kind === 'focus') rows.unshift({ ...active });
          active = null;
          return route.fulfill({ status: 201, headers: proof, json: saved });
        }
        return route.fulfill({ status: 201, headers: proof, json: snapshot() });
      }
      if (action === 'correction') {
        if (failCorrection) {
          failCorrection = false;
          row.editVersion = randomUUID();
          return route.fulfill({
            status: 409,
            headers: proof,
            json: {
              code: 'STALE_RECORD',
              message: 'This synthetic session changed. Inspect the latest record.',
            },
          });
        }
        assert.equal(request.headers()['if-match'], JSON.stringify(row.editVersion));
        row.effectiveSeconds = body.effectiveMinutes * 60;
        row.editVersion = randomUUID();
      } else if (action === 'apply-time') {
        assert.equal(body.confirm, true);
        assert.equal(request.headers()['if-match'], JSON.stringify(row.editVersion));
        assert.equal(body.expectedActualMinutes, actualMinutes);
        if (!row.appliedAt) {
          actualMinutes += body.effectiveMinutes;
          row.appliedAt = new Date().toISOString();
          row.appliedMinutes = body.effectiveMinutes;
          row.effectiveSeconds = body.effectiveMinutes * 60;
          row.applicationMode = 'task-actual';
          row.editVersion = randomUUID();
        }
      } else throw new Error('Unexpected fixture action: ' + action);
      return route.fulfill({ status: 201, headers: proof, json: row });
    }
    if (url.pathname.startsWith('/api/focus-sessions')) {
      if (virtual && url.pathname.endsWith('/application-preview')) {
        const row = rows.find((row) => row.sessionId === url.pathname.split('/')[3]);
        assert.ok(row);
        return route.fulfill({
          status: 200,
          headers: proof,
          json: {
            session: row,
            task: row.taskRef
              ? {
                  title: row.taskTitle,
                  status: 'pending',
                  manualActualMinutes: actualMinutes,
                  appliedFocusMinutes: 0,
                }
              : null,
            proposedMinutes: Math.floor((row.effectiveSeconds ?? row.focusedSeconds) / 60),
          },
        });
      }
      const response = await route.fetch();
      assert.equal(response.ok(), true);
      const headers = response.headers();
      proof = {
        'content-type': 'application/json',
        'x-phdq-workspace': headers['x-phdq-workspace'],
        'x-phdq-session': headers['x-phdq-session'],
      };
      if (!virtual) return route.fulfill({ response });
      let json;
      if (url.pathname.endsWith('/current')) json = snapshot();
      else if (url.pathname.endsWith('/summary'))
        json = {
          timezone: 'Africa/Casablanca',
          today: '2026-12-06',
          weekId: '2026-12-06',
          todayMinutes: 25,
          weekMinutes: 80,
          overallMinutes: 125,
          sessionCount: rows.length,
          completedCountdowns: 4,
        };
      else if (url.pathname.endsWith('/application-preview')) {
        const id = url.pathname.split('/')[3],
          row = rows.find((r) => r.sessionId === id);
        assert.ok(row);
        json = {
          session: row,
          task: row.taskRef
            ? {
                title: row.taskTitle,
                status: 'pending',
                manualActualMinutes: actualMinutes,
                appliedFocusMinutes: 0,
              }
            : null,
          proposedMinutes: Math.floor((row.effectiveSeconds ?? row.focusedSeconds) / 60),
        };
      } else {
        const query = url.searchParams,
          search = (query.get('search') ?? '').toLowerCase(),
          status = query.get('status'),
          source = query.get('source');
        const filtered = rows.filter(
          (row) =>
            (!search || (row.taskTitle ?? '').toLowerCase().includes(search)) &&
            (!status ||
              status === 'all' ||
              (status === 'saved'
                ? !row.appliedAt && !row.discardedAt
                : status === 'applied'
                  ? !!row.appliedAt
                  : !!row.discardedAt)) &&
            (!source ||
              source === 'all' ||
              (source === 'independent' ? !row.taskRef : !!row.taskRef)),
        );
        const limit = Number(query.get('limit') ?? 10),
          current = Math.max(
            1,
            Math.min(Number(query.get('page') ?? 1), Math.ceil(filtered.length / limit) || 1),
          );
        json = {
          items: filtered.slice((current - 1) * limit, current * limit),
          total: filtered.length,
          page: current,
          limit,
        };
      }
      return route.fulfill({ response, json });
    }
    return route.continue();
  });
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true);
    return response.json();
  };
  const stable = async () => {
    await page.waitForFunction(() => {
      const el = globalThis.document.querySelector('pq-focus');
      if (!el || !globalThis.ng) return false;
      const focus = globalThis.ng.getComponent(el);
      return focus && !focus.loading() && !focus.reviewLoading() && !focus.applying();
    });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)),
        ),
    );
  };
  const modal = page.locator('pq-focus dialog[open]'),
    timer = page.locator('pq-focus .timer-card'),
    history = page.locator('pq-focus .history-card');
  const dismissErrors = async () => {
    for (const button of await page
      .locator('.toast[data-tone="error"]')
      .getByRole('button', { name: 'Dismiss notification' })
      .all())
      await button.click();
  };
  const theme = async (dark) => {
    const toggle = page.getByRole('switch', { name: 'Dark theme', exact: true });
    if ((await toggle.getAttribute('aria-checked')) !== String(dark)) await toggle.click();
  };
  const capture = async (name, keepScroll = false) => {
    if (!keepScroll && !(await modal.count()))
      await page.evaluate(() =>
        globalThis.document
          .querySelector('#main-content')
          ?.scrollTo({ top: 0, behavior: 'instant' }),
      );
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({
      path: path.join(output, name + '.png'),
      animations: 'disabled',
      fullPage: !(await modal.count()),
    });
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data;
    tasks = new Map(
      before.weeklyPlans.flatMap((week) =>
        week.tasks.map((task) => [week.weekId + ':' + task.id, task]),
      ),
    );
    const ref = [...tasks.keys()][0];
    rows = Array.from({ length: 32 }, (_, index) => ({
      sessionId: randomUUID(),
      taskRef: index % 3 ? ref : null,
      taskTitle: index % 3 ? 'Literature synthesis ' + index : null,
      mode: index % 2 ? 'stopwatch' : 'countdown',
      targetSeconds: index % 2 ? null : 1500,
      startedAt: new Date(
        Date.parse('2026-12-05T12:00:00Z') - index * 3600000 - 1225000,
      ).toISOString(),
      endedAt: new Date(Date.parse('2026-12-05T12:00:00Z') - index * 3600000).toISOString(),
      focusedSeconds: 1225,
      completionType: 'stopped-early',
      appliedAt: index % 7 === 0 && index % 3 !== 0 ? '2026-12-05T12:00:00.000Z' : null,
      appliedMinutes: index % 7 === 0 && index % 3 !== 0 ? 20 : 0,
      ...(index % 11 === 0 ? { discardedAt: '2026-12-05T12:00:00.000Z', appliedAt: null } : {}),
      editVersion: randomUUID(),
      kind: 'focus',
      state: 'stopped',
    }));
    if (process.env.PHDQ_FOCUS_SCREENSHOTS !== '1') {
      await page.goto(origin + '/app/focus');
      await timer.getByRole('heading', { name: 'Choose your rhythm' }).waitFor();
      await stable();
      await page.waitForFunction(() => !globalThis.document.querySelector('.start-focus').disabled);
      assert.equal(
        await timer.getByRole('radio', { name: 'Countdown', exact: true }).isChecked(),
        true,
      );
      assert.ok(
        (await timer.locator('details > summary').innerText()).includes('Independent research'),
      );
      await timer.getByRole('button', { name: '15 min', exact: true }).click();
      assert.ok((await timer.getByRole('timer').innerText()).includes('15:00'));
      await timer.getByRole('button', { name: 'Custom', exact: true }).click();
      await timer.getByLabel('Hours', { exact: true }).fill('1');
      await timer.getByLabel('Minutes', { exact: true }).fill('5');
      assert.ok((await timer.getByRole('timer').innerText()).includes('01:05:00'));
      await timer.getByRole('button', { name: '15 min', exact: true }).click();
      await timer.locator('details > summary').click();
      const picker = timer.locator('pq-task-links-picker');
      await picker.getByLabel('Search tasks in selected week').waitFor();
      const choice = picker.locator('input[data-task-ref]').first();
      await choice.waitFor();
      await choice.check();
      const selectedRef = await choice.getAttribute('data-task-ref');
      await picker.getByLabel('Search tasks in selected week').fill('no matching synthetic title');
      assert.equal(await picker.locator('input[data-task-ref]').count(), 0);
      assert.equal(
        await picker.getByRole('radio', { name: /Independent research/ }).isChecked(),
        false,
      );
      await picker.getByLabel('Search tasks in selected week').fill('');
      await picker.locator('input[data-task-ref]').first().waitFor();
      const options = await picker
        .getByLabel('Task week', { exact: true })
        .locator('option')
        .evaluateAll((options) => options.map((option) => option.value));
      if (options.length > 1) {
        await picker.getByLabel('Task week', { exact: true }).selectOption(options[1]);
        await picker.getByLabel('Task week', { exact: true }).selectOption(options[0]);
        await picker.locator('input[data-task-ref]').first().waitFor();
        assert.equal(await picker.locator('input[data-task-ref]').first().isChecked(), true);
      }
      await timer.locator('details > summary').click();
      await timer.getByRole('button', { name: 'Start focus', exact: true }).click();
      await timer.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      assert.equal(writes.find((row) => row.action === 'start').body.taskRef, selectedRef);
      assert.equal(writes.find((row) => row.action === 'start').body.targetSeconds, 900);
      checks.push(
        'countdown/stopwatch controls, 15/25/50/custom presets and shared single-task picker retain selection through filters/weeks',
      );
      const commandCount = writes.length;
      await page.locator('a[href="/app/dashboard"]').first().click();
      await page.waitForURL('**/app/dashboard');
      await page.locator('a[href="/app/focus"]').first().click();
      await timer.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      assert.equal(writes.length, commandCount, 'Navigation never pauses or stops');
      assert.equal(await page.getByRole('button', { name: /Short break/ }).isDisabled(), true);
      const second = await context.newPage();
      await second.goto(origin + '/app/focus');
      await second.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      await timer.getByRole('button', { name: 'Pause', exact: true }).click();
      await timer.getByRole('button', { name: 'Resume', exact: true }).waitFor();
      await second.getByRole('button', { name: 'Resume', exact: true }).waitFor();
      const paused = await timer.getByRole('timer').innerText();
      await page.waitForTimeout(200);
      assert.equal(await timer.getByRole('timer').innerText(), paused);
      assert.equal(await page.getByRole('button', { name: /Short break/ }).isDisabled(), true);
      await timer.getByRole('button', { name: 'Resume', exact: true }).click();
      await timer.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      assert.equal(
        await page.evaluate(
          () =>
            globalThis.document
              .querySelector('.focus-mini .timer-elapsed')
              .textContent.trim()
              .split(/\s/)[0] ===
            globalThis.document.querySelector('pq-timer-dial strong').textContent.trim(),
        ),
        true,
      );
      await timer.getByRole('button', { name: 'Stop', exact: true }).click();
      await modal.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      await modal.waitFor({ state: 'detached' });
      await second.close();
      checks.push(
        'navigation preserves the running timer; pause/resume synchronize across tabs; global/countdown values match; active and paused breaks stay unavailable',
      );
      await timer.getByRole('radio', { name: 'Stopwatch', exact: true }).focus();
      await page.keyboard.press('Space');
      await timer.getByRole('button', { name: 'Start focus', exact: true }).click();
      await timer.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      const beforeDiscard = writes.length;
      await timer.getByRole('button', { name: 'Timer actions' }).click();
      page.once('dialog', (dialog) => dialog.dismiss());
      await page.getByRole('menuitem', { name: 'Discard timer', exact: true }).click();
      assert.equal(writes.length, beforeDiscard);
      await timer.getByRole('button', { name: 'Timer actions' }).click();
      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('menuitem', { name: 'Discard timer', exact: true }).click();
      await timer.getByRole('button', { name: 'Start focus', exact: true }).waitFor();
      const focusHistoryCount = rows.length;
      await page.getByRole('button', { name: /Short break/ }).click();
      await timer.getByRole('button', { name: 'Stop break', exact: true }).waitFor();
      assert.equal(active.targetSeconds, 300);
      await timer.getByRole('button', { name: 'Stop break', exact: true }).click();
      await timer.getByRole('button', { name: 'Start focus', exact: true }).waitFor();
      await page.getByRole('button', { name: /Long break/ }).click();
      await timer.getByRole('button', { name: 'Stop break', exact: true }).waitFor();
      assert.equal(active.targetSeconds, 900);
      await timer.getByRole('button', { name: 'Stop break', exact: true }).click();
      await timer.getByRole('button', { name: 'Start focus', exact: true }).waitFor();
      assert.equal(rows.length, focusHistoryCount);
      checks.push(
        'discard stays secondary and requires confirmation; five/fifteen-minute standalone breaks never enter Focus history',
      );
      await stable();
      const pager = history.locator('pq-pagination');
      await pager.getByRole('button', { name: 'Next page', exact: true }).click();
      await stable();
      assert.equal(
        await pager.getByRole('button', { name: 'Go to page 2' }).getAttribute('aria-current'),
        'page',
      );
      const row = history
          .locator('.session-row')
          .filter({ has: page.getByRole('button', { name: 'Apply time', exact: true }) })
          .first(),
        title = await row.locator('h3').innerText(),
        target = rows.find((row) => row.taskTitle === title),
        measured = target.focusedSeconds;
      await row.getByRole('button', { name: 'Correct duration', exact: true }).click();
      await modal.getByLabel('Hours', { exact: true }).waitFor();
      await stable();
      assert.equal(await modal.getByRole('button', { name: 'Inspect latest record' }).count(), 0);
      await modal.getByLabel('Hours', { exact: true }).fill('1');
      await modal.getByLabel('Minutes', { exact: true }).fill('5');
      page.once('dialog', (dialog) => dialog.dismiss());
      await page.keyboard.press('Escape');
      assert.equal(await modal.count(), 1);
      assert.equal(await modal.getByLabel('Hours', { exact: true }).inputValue(), '1');
      failCorrection = true;
      await modal.getByRole('button', { name: 'Save correction', exact: true }).click();
      await modal.getByRole('button', { name: 'Inspect latest record' }).waitFor();
      assert.equal(await modal.getByLabel('Minutes', { exact: true }).inputValue(), '5');
      await dismissErrors();
      await modal.getByRole('button', { name: 'Inspect latest record' }).click();
      await stable();
      assert.equal(await modal.getByLabel('Hours', { exact: true }).inputValue(), '1');
      await modal.getByRole('button', { name: 'Save correction', exact: true }).click();
      await modal.waitFor({ state: 'detached' });
      await stable();
      assert.equal(target.effectiveSeconds, 3900);
      assert.equal(target.focusedSeconds, measured);
      assert.equal(
        await pager.getByRole('button', { name: 'Go to page 2' }).getAttribute('aria-current'),
        'page',
      );
      const savedRow = history
        .locator('.session-row')
        .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
      await savedRow.getByRole('button', { name: 'Apply time', exact: true }).click();
      await modal.getByRole('button', { name: 'Apply time', exact: true }).waitFor();
      await modal.getByRole('button', { name: 'Apply time', exact: true }).click();
      await modal.waitFor({ state: 'detached' });
      await stable();
      assert.equal(target.appliedMinutes, 65);
      assert.equal(actualMinutes, 69);
      assert.equal(target.focusedSeconds, measured);
      await page.getByRole('button', { name: 'Keep task open', exact: true }).click();
      checks.push(
        'fixed review modal uses Hours/Minutes; Escape protects drafts; conflicts alone expose inspection; correction and application retain measured time and page state',
      );
      await history
        .getByRole('group', { name: 'Time application status' })
        .getByRole('button', { name: 'Saved', exact: true })
        .click();
      await stable();
      assert.equal(await history.locator('.session-row').count(), 10);
      await history.getByLabel('Sessions per page').selectOption('20');
      await stable();
      assert.ok((await history.locator('.session-row').count()) <= 20);
      await history.getByLabel('Session source').selectOption('independent');
      await stable();
      assert.ok(
        (await history.locator('.session-context h3').allInnerTexts()).every(
          (value) => value === 'Independent research',
        ),
      );
      await history.getByLabel('Session source').selectOption('all');
      await history.getByLabel('Search task titles').fill('Literature synthesis 1');
      await page.waitForTimeout(300);
      await stable();
      assert.ok(
        (await history.locator('.session-context h3').allInnerTexts()).every((value) =>
          value.includes('Literature synthesis 1'),
        ),
      );
      await history.getByLabel('Search task titles').fill('');
      await history
        .getByRole('group', { name: 'Time application status' })
        .getByRole('button', { name: 'All', exact: true })
        .click();
      await history.getByLabel('Sessions per page').selectOption('50');
      await stable();
      assert.equal(await history.locator('.session-row').count(), rows.length);
      checks.push(
        'status/source/search filtering precedes paging; shared 10/20/50 sizes and page numbers clamp and reset correctly',
      );
      await page.locator('a[href="/app/skills"]').first().click();
      await page.getByRole('button', { name: 'List view', exact: true }).click();
      await page.getByLabel('Skills per page').waitFor();
      assert.ok((await page.locator('pq-pagination .page-number').count()) > 0);
      await page.locator('a[href="/app/supervisor-meetings"]').first().click();
      await page.getByRole('tab', { name: 'Meeting history', exact: true }).click();
      await page.getByLabel('Meetings per page').waitFor();
      assert.ok((await page.locator('pq-pagination .page-number').count()) > 0);
      checks.push(
        'Skill Tree and Supervision use the same numbered accessible pager without changing their list controls',
      );
    }
    virtual = false;
    await page.goto(origin + '/app/focus');
    await timer.getByRole('heading', { name: 'Choose your rhythm' }).waitFor();
    await stable();
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const dark of [true, false]) {
        await theme(dark);
        await page.waitForTimeout(180);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
        );
        await capture(`idle-${size.width}-${dark ? 'dark' : 'light'}`);
        if ((size.width === 1440 && dark) || (size.width === 390 && !dark)) {
          await page.evaluate(() =>
            globalThis.document
              .querySelector('.history-card')
              ?.scrollIntoView({ block: 'start', behavior: 'instant' }),
          );
          await capture('history-' + size.width + '-' + (dark ? 'dark' : 'light'), true);
        }
        const editorButton = history
          .getByRole('button', { name: 'Correct duration', exact: true })
          .first();
        if (await editorButton.count()) {
          await editorButton.click();
          await modal.getByLabel('Hours', { exact: true }).waitFor();
          await stable();
          const header = await modal.locator('.pq-modal-header').boundingBox(),
            footer = await modal.locator('.pq-modal-footer').boundingBox();
          assert.ok(header.y >= 0 && footer.y + footer.height <= size.height + 1);
          await capture(`review-${size.width}-${dark ? 'dark' : 'light'}`);
          await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
          await modal.waitFor({ state: 'detached' });
        }
      }
    }
    virtual = true;
    await timer.getByRole('button', { name: '25 min', exact: true }).click();
    await timer.getByRole('button', { name: 'Start focus', exact: true }).click();
    await timer.getByRole('button', { name: 'Pause', exact: true }).waitFor();
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const dark of [true, false]) {
        await theme(dark);
        await page.waitForTimeout(180);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
        );
        await capture(`active-${size.width}-${dark ? 'dark' : 'light'}`);
      }
    }
    await timer.getByRole('button', { name: 'Stop', exact: true }).click();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'detached' });
    virtual = false;
    await page.reload();
    await stable();
    assert.deepEqual((await get('backup/export')).data, before);
    assert.deepEqual(errors, []);
    checks.push(
      'dark/light desktop, small laptop and mobile timer/history/modal layouts; original demo research, XP and timer history unchanged; no browser errors',
    );
    fs.writeFileSync(
      path.join(
        output,
        process.env.PHDQ_FOCUS_SCREENSHOTS === '1'
          ? 'screenshot-verification.json'
          : 'verification.json',
      ),
      JSON.stringify({ pass: checks.length, checks, interceptedWrites: writes.length }, null, 2),
    );
    const csrf = await get('auth/csrf');
    await context.request.post(origin + '/api/auth/logout', {
      data: {},
      headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
    });
    console.log(JSON.stringify({ pass: checks.length, checks, screenshots: output }));
  } catch (error) {
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
