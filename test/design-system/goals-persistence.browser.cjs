// Real confirmations, restricted to a newly created goal in the owned local UX demo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve('.artifacts/feature-3.13/review-04/refinements');
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function main() {
  const cfg = configuration();
  // Read-only ownership proof. Never connect to research/Atlas or load its configuration.
  const client = await new MongoClient(URI, { serverSelectionTimeoutMS: 5000 }).connect();
  let workspace;
  try {
    const { db, marker } = await ownedDatabase(client, cfg);
    assert.equal(marker.seedState, 'complete');
    const user = await db.collection('auth_users').findOne({ emailNormalized: cfg.email });
    assert.ok(user);
    workspace = await db.collection('workspaces').findOne({ createdBy: user._id });
    assert.ok(workspace);
  } finally {
    await client.close();
  }
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  fs.mkdirSync(output, { recursive: true });
  const cases = [],
    errors = [],
    blocked = [];
  let goalId = '',
    confirmations = 0,
    stale = false;
  const title = 'UX Review 04 persistence · ' + randomUUID().slice(0, 8);
  const frame = page.locator('pq-planning-editor dialog[open]');
  const check = async (name, run) => {
    try {
      await run();
      cases.push(name);
      console.log('PASS: ' + name);
    } catch (error) {
      throw new Error(name + ': ' + String(error.message).split('\n')[0], { cause: error });
    }
  };
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true, 'Synthetic API read');
    assert.equal(
      response.headers()['x-phdq-workspace'],
      String(workspace._id),
      'Owned demo workspace',
    );
    return response.json();
  };
  const current = async () => (await get('goals')).find((goal) => goal.id === goalId);
  const button = (name) => frame.getByRole('button', { name, exact: true });
  const clickIntent = async (name) => {
    await button(name).click();
    await frame.getByRole('heading', { name: 'Review before saving', exact: true }).waitFor();
  };
  const close = async () => {
    await frame.locator('.pq-modal-header .icon-button').click();
    await frame.waitFor({ state: 'hidden' });
  };
  const reload = async () => {
    await page.goto(origin + '/app/goals?status=');
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
  };
  const card = () =>
    page
      .locator('pq-goal-card')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const openLinks = async () => {
    if (!(await frame.count())) {
      await card().getByRole('button', { name: 'Goal actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Link activities', exact: true }).click();
    } else await button('Link activities').click();
    await frame.locator('pq-task-links-picker .task-option').first().waitFor();
    assert.equal(
      await frame
        .getByRole('tab', { name: 'Activities', exact: true })
        .getAttribute('aria-selected'),
      'true',
    );
    assert.equal(await frame.locator('pq-goal-fields').count(), 0);
    assert.equal(await frame.evaluate((el) => el.classList.contains('pq-drawer')), true);
  };
  const geometry = async () => {
    const result = await frame.evaluate((el) => {
      const box = el.getBoundingClientRect(),
        body = el.querySelector('.pq-modal-body'),
        footer = el.querySelector('.pq-modal-footer');
      const close = el.querySelector('.pq-modal-header .icon-button'),
        r = close.getBoundingClientRect();
      return {
        fits:
          box.left >= 0 &&
          box.right <= globalThis.innerWidth + 1 &&
          box.top >= 0 &&
          box.bottom <= globalThis.innerHeight + 1,
        overflow: body.scrollWidth <= body.clientWidth + 1,
        footer: !footer || footer.getBoundingClientRect().bottom <= globalThis.innerHeight,
        close: close.contains(
          globalThis.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        ),
      };
    });
    assert.deepEqual(result, { fits: true, overflow: true, footer: true, close: true });
  };
  try {
    page.on('pageerror', () => errors.push('Browser runtime error'));
    page.on('dialog', (dialog) => dialog.accept());
    await context.route('**/*', async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== origin) return route.abort('blockedbyclient');
      if (url.pathname === '/api/weekly-plans/planning/confirm') {
        const command = request.postDataJSON().command;
        const allowed =
          (command.kind === 'create-goal' && !goalId && command.goal.title === title) ||
          (command.kind === 'edit-goal' && goalId && command.goalId === goalId);
        if (!allowed) {
          blocked.push('Unexpected confirmation');
          return route.abort('blockedbyclient');
        }
        if (stale) {
          stale = false;
          return route.fulfill({
            status: 409,
            json: { code: 'STALE_PREVIEW', message: 'Synthetic stale confirmation. Review again.' },
          });
        }
        confirmations++;
        return route.continue();
      }
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        url.pathname !== '/api/weekly-plans/planning/preview' &&
        !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
      ) {
        blocked.push('Unexpected research write');
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data;
    const weeks = await get('weekly-plans');
    const plans = await Promise.all(
      weeks.slice(0, 2).map((week) => get('weekly-plans/' + week.id)),
    );
    const tasks = plans.map((plan, index) => ({
      plan,
      task:
        plan.tasks.find((task) => task.status === (index ? 'pending' : 'completed')) ||
        plan.tasks[0],
    }));
    const refs = tasks.map(({ plan, task }) => plan.weekId + ':' + task.id);
    const choose = async () => {
      for (const { plan, task } of tasks) {
        await frame.getByLabel('Task week', { exact: true }).selectOption(plan.id);
        await frame.locator('input[data-task-ref="' + plan.weekId + ':' + task.id + '"]').check();
      }
    };
    await page.goto(origin + '/app/goals?status=');
    await check(
      'Create goal: intent opens preview, explicit confirmation persists across reload',
      async () => {
        await page.getByRole('button', { name: 'New goal', exact: true }).click();
        await button('Create goal').click();
        await frame.getByText('Goal title is required.', { exact: true }).waitFor();
        await frame.getByLabel('Goal title', { exact: true }).fill(title);
        await frame
          .getByLabel('Description', { exact: true })
          .fill('Synthetic persistence check; original research is excluded.');
        await frame
          .getByLabel('Expected deliverable', { exact: true })
          .fill('A verified, reusable UX example');
        const marker = frame
          .locator('input[name="goal.title"]')
          .locator('..')
          .locator('.pq-required-marker');
        assert.equal(await marker.getAttribute('aria-hidden'), 'true');
        await clickIntent('Create goal');
        assert.equal(
          (await get('goals')).some((goal) => goal.title === title),
          false,
        );
        await button('Confirm goal creation').click();
        await frame.waitFor({ state: 'hidden' });
        goalId = (await get('goals')).find((goal) => goal.title === title)?.id;
        assert.ok(goalId);
        await reload();
      },
    );
    const metadata = await current();
    await check(
      'Inline links: tab/width/filter drafts persist and Cancel returns to readonly Activities',
      async () => {
        await openLinks();
        await choose();
        await frame.getByRole('tab', { name: 'Overview', exact: true }).click();
        await frame.getByRole('tab', { name: 'Activities', exact: true }).click();
        await button('Expand details').click();
        await button('Collapse details').click();
        assert.equal(await frame.locator('.selection-count').innerText(), '2 selected');
        await frame
          .getByLabel('Search tasks in selected week', { exact: true })
          .fill('no matching synthetic task');
        await frame.getByLabel('Show activities', { exact: true }).selectOption('selected');
        assert.equal(await frame.locator('.selection-count').innerText(), '2 selected');
        await button('Cancel').click();
        await button('Link activities').waitFor();
        assert.equal(
          await frame
            .getByRole('tab', { name: 'Activities', exact: true })
            .getAttribute('aria-selected'),
          'true',
        );
        assert.deepEqual((await current()).linkedTaskIds, []);
      },
    );
    await check(
      'Real cross-week link save/reload preserves metadata, validation and authoritative progress',
      async () => {
        await openLinks();
        await choose();
        await clickIntent('Save links');
        assert.deepEqual((await current()).linkedTaskIds, []);
        await button('Confirm links').click();
        await button('Link activities').waitFor();
        const saved = await current();
        assert.deepEqual([...saved.linkedTaskIds].sort(), [...refs].sort());
        for (const key of ['title', 'description', 'deliverable', 'scope', 'status', 'completedAt'])
          assert.deepEqual(saved[key], metadata[key]);
        assert.equal(
          saved.progress.percentage,
          Math.round((tasks.filter(({ task }) => task.status === 'completed').length / 2) * 100),
        );
        await close();
        await reload();
        await card().getByRole('button', { name: 'View details', exact: true }).click();
        await frame.getByRole('tab', { name: 'Activities', exact: true }).click();
        for (const { task } of tasks) await frame.getByText(task.title, { exact: true }).waitFor();
      },
    );
    await check(
      'Real metadata edit/reload retains activity links and full form controls',
      async () => {
        await button('Edit').click();
        await frame
          .getByLabel('Description', { exact: true })
          .fill('Updated synthetic metadata with task links preserved.');
        await frame.locator('summary').filter({ hasText: 'Linked tasks' }).click();
        await frame.getByLabel('Task week', { exact: true }).waitFor();
        await clickIntent('Save changes');
        await button('Confirm changes').click();
        await button('Edit').waitFor();
        await close();
        await reload();
        const saved = await current();
        assert.equal(saved.description, 'Updated synthetic metadata with task links preserved.');
        assert.deepEqual([...saved.linkedTaskIds].sort(), [...refs].sort());
      },
    );
    await check(
      'Real unlink save/reload and failed confirmation preserve unrelated goal data',
      async () => {
        await openLinks();
        await frame.getByLabel('Task week', { exact: true }).selectOption(tasks[0].plan.id);
        await frame.locator('input[data-task-ref="' + refs[0] + '"]').uncheck();
        await clickIntent('Save links');
        stale = true;
        await button('Confirm links').click();
        await frame
          .locator('.pq-modal-body > p.warning')
          .filter({ hasText: 'Synthetic stale confirmation. Review again.' })
          .waitFor();
        assert.equal(await frame.locator('.selection-count').innerText(), '1 selected');
        assert.equal(await button('Confirm links').count(), 0);
        assert.equal((await current()).linkedTaskIds.length, 2);
        await clickIntent('Save links');
        await button('Confirm links').click();
        await button('Link activities').waitFor();
        await close();
        await reload();
        assert.deepEqual((await current()).linkedTaskIds, [refs[1]]);
      },
    );
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await check(
          `Goal refinements ${width} ${dark ? 'dark' : 'light'}: toolbar, cards and inline editor`,
          async () => {
            await page.setViewportSize({ width, height });
            const theme = page.getByRole('switch', { name: 'Dark theme', exact: true });
            if (((await theme.getAttribute('aria-checked')) === 'true') !== dark)
              await theme.click();
            const search = page.getByRole('searchbox', { name: 'Search goals', exact: true });
            await search.fill(title);
            assert.equal(await search.getAttribute('placeholder'), 'Search goals...');
            const hierarchy = await card().evaluate((el) => {
              const title = el.querySelector('h3').getBoundingClientRect(),
                badge = el.querySelector('.scope-label').getBoundingClientRect(),
                icon = el.querySelector('header > pq-icon').getBoundingClientRect();
              return {
                badgeBelow: badge.top >= title.bottom,
                iconAligned: Math.abs(title.top - icon.top) < 5,
              };
            });
            assert.deepEqual(hierarchy, { badgeBelow: true, iconAligned: true });
            await page.screenshot({
              path: path.join(output, `goals-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await openLinks();
            await geometry();
            await frame
              .locator('.pq-modal-body')
              .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
            await page.screenshot({
              path: path.join(output, `activities-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await button('Cancel').click();
            await button('Link activities').waitFor();
            await close();
          },
        );
      }
    await check(
      'Task-side linking stays modal; duration captions, alignment and required markers remain usable',
      async () => {
        await page.setViewportSize({ width: 1280, height: 600 });
        const plan = plans[0],
          task = plan.tasks[0];
        await page.goto(origin + '/app/weekly-plan?week=' + plan.id);
        await page.locator('.day-navigation button').first().waitFor();
        const day = Math.round(
          (Date.parse(task.date + 'T12:00:00Z') - Date.parse(plan.startDate + 'T12:00:00Z')) /
            86400000,
        );
        await page.locator('.day-navigation button').nth(day).click();
        const taskCard = page
          .locator('pq-plan-task')
          .filter({ has: page.getByRole('heading', { name: task.title, exact: true }) });
        await taskCard.getByRole('button', { name: 'Task actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Link to goal', exact: true }).click();
        await frame.getByRole('heading', { name: 'Link to goals', exact: true }).waitFor();
        assert.equal(await frame.evaluate((el) => el.matches(':modal')), true);
        assert.equal(await frame.locator('pq-task-fields').count(), 0);
        await close();
        await page.getByRole('button', { name: 'New task', exact: true }).click();
        await frame.getByLabel('Task title', { exact: true }).fill('Unsaved duration layout check');
        for (const label of ['Hours', 'Minutes']) {
          const field = frame.getByLabel(label, { exact: true });
          await field.waitFor();
          assert.equal(await field.locator('..').locator('span').first().isVisible(), true);
        }
        const aligned = await frame.evaluate(
          (el) =>
            Math.abs(
              el.querySelector('input[name="task.date"]').getBoundingClientRect().top -
                el
                  .querySelector('input[name="task.estimatedMinutes.hours"]')
                  .getBoundingClientRect().top,
            ) < 3,
        );
        assert.equal(aligned, true, 'Date and duration inputs align');
        await geometry();
        await page.screenshot({ path: path.join(output, 'task-fields.png') });
        await close();
      },
    );
    const after = (await get('backup/export')).data;
    const baseline = { ...after, goals: after.goals.filter((goal) => String(goal.id) !== goalId) };
    assert.equal(
      digest(baseline),
      digest(before),
      'All pre-existing synthetic research and XP/streak/history preserved',
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          cases,
          realConfirmations: confirmations,
          ownedDemoVerified: true,
          existingResearchUnchanged: true,
          errors,
          blockedWrites: blocked,
        },
        null,
        2,
      ),
    );
    console.log(
      `PASS: ${cases.length} cases; ${confirmations} real confirmations; existing synthetic research unchanged.`,
    );
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    try {
      const csrf = await (await context.request.get(origin + '/api/auth/csrf')).json();
      if (csrf.csrfToken)
        await context.request.post(origin + '/api/auth/logout', {
          data: {},
          headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
        });
    } catch {
      /* Own synthetic session only. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
