// Real demo authentication/reads; all timer writes are intercepted synthetic responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve('.artifacts/feature-3.13/review-09b');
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
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [],
    checks = [],
    writes = [];
  context.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  page.on('pageerror', (e) => errors.push(e.message));
  let active = null,
    proof,
    offset = 0,
    notices = 0;
  const records = new Map();
  const now = () => Date.now() + offset;
  const iso = () => new Date(now()).toISOString();
  const elapsed = (value) =>
    Math.min(
      value.targetSeconds * 1000,
      value.confirmedMilliseconds +
        (value.state === 'running' ? Math.max(0, now() - Date.parse(value.intervalStartedAt)) : 0),
    );
  const project = (value) => {
    const expired = value.state === 'running' && elapsed(value) >= value.targetSeconds * 1000;
    return {
      ...value,
      state: expired ? 'stopped' : value.state,
      elapsedMilliseconds: elapsed(value),
      needsFinalization: expired,
    };
  };
  const snapshot = (row) =>
    row
      ? {
          ...row,
          serverNow: iso(),
          elapsedMilliseconds:
            row.confirmedMilliseconds +
            (row.state === 'running' ? Math.max(0, now() - Date.parse(row.intervalStartedAt)) : 0),
          ...(row.break ? { break: project(row.break) } : {}),
          ...(row.breakPolicy
            ? {
                standaloneBreak: project({
                  ...row,
                  breakId: row.sessionId,
                  policy: 'target',
                  notifiedAt: row.breakNotifiedAt,
                }),
              }
            : {}),
        }
      : null;
  const finish = (value) => {
    value.confirmedMilliseconds = elapsed(value);
    value.state = 'stopped';
    value.intervalStartedAt = null;
    value.endedAt = iso();
  };
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const mutable = !['GET', 'HEAD', 'OPTIONS'].includes(request.method());
    if (mutable && !url.pathname.startsWith('/api/auth/')) {
      assert.ok(
        url.pathname.startsWith('/api/focus-sessions/'),
        'Unexpected research write blocked',
      );
      const [, , , id, action, breakId, command] = url.pathname.split('/');
      writes.push({ action, command });
      const row = records.get(id),
        body = request.postDataJSON();
      let result;
      if (action === 'breaks') {
        assert.ok(row);
        if (!breakId) {
          assert.equal(row.kind, 'focus');
          assert.ok(!row.break || row.break.state === 'stopped');
          row.confirmedMilliseconds = snapshot(row).elapsedMilliseconds;
          row.state = 'paused';
          row.intervalStartedAt = null;
          row.break = {
            ...body,
            policy: 'target',
            state: 'running',
            startedAt: iso(),
            endedAt: null,
            confirmedMilliseconds: 0,
            intervalStartedAt: iso(),
            lastChangedAt: iso(),
          };
        } else {
          const value = row.break ?? row;
          assert.equal(breakId, row.break?.breakId ?? row.sessionId);
          if (command === 'notice') {
            const key = row.break ? 'notifiedAt' : 'breakNotifiedAt';
            const announce = !value[key];
            value[key] = value[key] ?? iso();
            if (announce) notices++;
            row.editVersion = randomUUID();
            result = { session: snapshot(row), announce };
          } else if (command === 'reconcile') {
            if (value.state === 'running' && elapsed(value) >= value.targetSeconds * 1000)
              finish(value);
          } else if (command === 'end') finish(value);
          else if (command === 'pause') {
            value.confirmedMilliseconds = elapsed(value);
            value.state = 'paused';
            value.intervalStartedAt = null;
          } else if (command === 'resume') {
            value.state = 'running';
            value.intervalStartedAt = iso();
          } else throw new Error('Unexpected break command');
        }
      } else if (['pause', 'resume', 'reconcile', 'stop'].includes(action)) {
        assert.ok(row);
        assert.ok(!row.break || row.break.state === 'stopped');
        if (action === 'reconcile') {
          assert.equal(row.breakPolicy, 'target');
          if (elapsed(row) >= row.targetSeconds * 1000) finish(row);
        } else if (action === 'pause') {
          row.confirmedMilliseconds = snapshot(row).elapsedMilliseconds;
          row.state = 'paused';
          row.intervalStartedAt = null;
        } else if (action === 'resume') {
          row.state = 'running';
          row.intervalStartedAt = iso();
        } else finish(row);
        if (row.state === 'stopped') active = null;
      } else throw new Error('Unexpected fixture action');
      row.editVersion = randomUUID();
      return route.fulfill({ status: 201, headers: proof, json: result ?? snapshot(row) });
    }
    if (url.pathname.startsWith('/api/focus-sessions')) {
      const response = await route.fetch();
      assert.ok(response.ok());
      const headers = response.headers();
      proof = {
        'content-type': 'application/json',
        'x-phdq-workspace': headers['x-phdq-workspace'],
        'x-phdq-session': headers['x-phdq-session'],
      };
      const json = url.pathname.endsWith('/current') ? snapshot(active) : await response.json();
      return route.fulfill({ response, json });
    }
    return route.continue();
  });
  const get = async (endpoint) => {
    const r = await context.request.get(origin + '/api/' + endpoint);
    assert.ok(r.ok());
    return r.json();
  };
  const refresh = async (p) => {
    await p.evaluate(async () => {
      await globalThis.ng
        .getComponent(globalThis.document.querySelector('pq-shell'))
        .focus.refresh();
    });
    await p.waitForFunction(
      () => !globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell')).focus.busy(),
    );
  };
  const create = (state, taskRef, kind = 'focus', policy = false) => {
    active = {
      sessionId: randomUUID(),
      kind,
      mode: 'countdown',
      targetSeconds: kind === 'break' ? 300 : 1500,
      taskRef,
      taskTitle: taskRef ? 'Compare literature review frameworks' : null,
      state,
      timerPolicy: 'manual',
      startedAt: iso(),
      endedAt: null,
      confirmedMilliseconds: kind === 'focus' ? 1250 : 0,
      intervalStartedAt: state === 'running' ? iso() : null,
      focusedSeconds: 0,
      appliedAt: null,
      appliedMinutes: 0,
      editVersion: randomUUID(),
      ownerToken: null,
      heartbeatSequence: 0,
      recovered: false,
      leaseUntil: null,
      activityUntil: null,
      ...(policy ? { breakPolicy: 'target' } : {}),
    };
    records.set(active.sessionId, active);
    return active;
  };
  const capture = async (name) => {
    await page.evaluate(() =>
      globalThis.document.querySelector('#main-content')?.scrollTo({ top: 0, behavior: 'instant' }),
    );
    await page.waitForTimeout(180);
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data;
    const week = before.weeklyPlans[0],
      ref = week.weekId + ':' + week.tasks[0].id;
    create('running', ref);
    const parentId = active.sessionId;
    await page.goto(origin + '/app/focus');
    const timer = page.locator('pq-focus .timer-card');
    await timer.getByRole('button', { name: 'Pause Focus', exact: true }).waitFor();
    await page.getByRole('button', { name: /Short break/ }).click();
    await timer.getByRole('button', { name: 'Pause break', exact: true }).waitFor();
    assert.equal(active.sessionId, parentId);
    assert.equal(active.taskRef, ref);
    const frozen = active.confirmedMilliseconds;
    await timer.getByRole('button', { name: 'Pause break', exact: true }).focus();
    await page.keyboard.press('Space');
    await timer.getByRole('button', { name: 'Resume break', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await timer.getByRole('button', { name: 'Resume break', exact: true }).click();
    const second = await context.newPage();
    await second.goto(origin + '/app/focus');
    await second.getByRole('button', { name: 'Pause break', exact: true }).waitFor();
    await page.reload();
    await timer.getByRole('button', { name: 'Pause break', exact: true }).waitFor();
    assert.equal(active.confirmedMilliseconds, frozen);
    checks.push(
      'Running Focus suspension preserves identity/task/fraction; keyboard break pause/resume, reload and second-tab recovery',
    );
    for (const dark of [true, false]) {
      const toggle = page.getByRole('switch', { name: 'Dark theme', exact: true });
      if ((await toggle.getAttribute('aria-checked')) !== String(dark)) await toggle.click();
      for (const size of [
        { width: 1440, height: 900 },
        { width: 1280, height: 600 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(size);
        await capture(`break-${size.width}-${dark ? 'dark' : 'light'}`);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
        );
        const box = await timer
          .getByRole('button', { name: 'End break', exact: true })
          .boundingBox();
        const circle = await timer.locator('pq-timer-dial').boundingBox();
        assert.ok(
          box && circle && box.y >= circle.y + circle.height,
          'Controls below enlarged dial',
        );
      }
    }
    await timer.getByRole('button', { name: 'End break', exact: true }).click();
    await timer.getByRole('button', { name: 'Resume Focus', exact: true }).waitFor();
    assert.equal(active.state, 'paused');
    assert.equal(active.confirmedMilliseconds, frozen);
    await timer.getByRole('button', { name: 'Resume Focus', exact: true }).click();
    await timer.getByRole('button', { name: 'Pause Focus', exact: true }).click();
    await page.getByRole('button', { name: /Long break/ }).click();
    await timer.getByRole('button', { name: 'Pause break', exact: true }).waitFor();
    const afterFocus = active.confirmedMilliseconds;
    offset += 900001;
    await Promise.all([refresh(page), refresh(second)]);
    await timer.getByRole('button', { name: 'Resume Focus', exact: true }).waitFor();
    await page.waitForFunction(
      () =>
        globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell')).focus.snapshot()
          ?.break?.notifiedAt,
    );
    assert.equal(active.confirmedMilliseconds, afterFocus);
    assert.equal(notices, 2);
    await page.reload();
    await second.close();
    await timer.getByRole('button', { name: 'Resume Focus', exact: true }).waitFor();
    assert.equal(notices, 2);
    checks.push(
      'Manual/natural ending keeps Focus paused; explicit resumption; cross-tab/reload notice claims exactly once, immutable Focus duration during breaks',
    );
    await page.setViewportSize({ width: 1280, height: 600 });
    await capture('focus-paused-laptop');
    create('running', null, 'break', true);
    await refresh(page);
    offset += 300001;
    await refresh(page);
    await page.getByRole('button', { name: 'Start focus', exact: true }).waitFor();
    assert.equal(notices, 3);
    create('running', null, 'break');
    await refresh(page);
    offset += 600000;
    await refresh(page);
    await timer.getByRole('button', { name: 'End break', exact: true }).waitFor();
    assert.equal(active.state, 'running');
    checks.push(
      'New standalone breaks complete naturally; legacy standalone breaks retain manual behavior',
    );
    active = null;
    await refresh(page);
    assert.deepEqual((await get('backup/export')).data, before);
    assert.deepEqual(errors, []);
    checks.push(
      'Dark/light desktop, 1280x600 and mobile layouts; no overflow; controls visible; stored demo research/XP/history unchanged',
    );
    fs.writeFileSync(
      path.join(output, 'verification.json'),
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
