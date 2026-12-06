// Existing synthetic workspace only. Confirmation responses are browser fixtures, never writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve(
  '.artifacts/feature-3.13/review-03',
  process.env.PHDQ_REVIEW_CASE?.toLowerCase().includes('refinement') ? 'refinements' : '.',
);
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
async function main() {
  const cfg = configuration();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find((file) => fs.existsSync(file));
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [],
    writes = [],
    cases = [],
    previewCommands = [],
    confirmations = [];
  let mode = 'normal';
  let privateHeaders = {};
  const json = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true, 'Synthetic read succeeds');
    if (endpoint === 'goals') {
      const headers = response.headers();
      privateHeaders = Object.fromEntries(
        ['x-phdq-workspace', 'x-phdq-session'].map((key) => [key, headers[key]]),
      );
    }
    return response.json();
  };
  const check = async (name, run) => {
    if (process.env.PHDQ_REVIEW_CASE && !new RegExp(process.env.PHDQ_REVIEW_CASE, 'i').test(name))
      return;
    try {
      await run();
      cases.push(name);
      console.log('PASS: ' + name);
    } catch (error) {
      throw new Error(`${name}: ${String(error.message).split('\n')[0]}`, { cause: error });
    }
  };
  const modal = page.locator('dialog[open]');
  const frame = async () => {
    await modal.waitFor();
    for (const bottom of [false, true]) {
      await modal
        .locator('.pq-modal-body')
        .evaluate(
          (el, bottom) => el.scrollTo({ top: bottom ? el.scrollHeight : 0, behavior: 'instant' }),
          bottom,
        );
      const bounds = await modal.evaluate((el) => {
        const d = el.getBoundingClientRect(),
          h = el.querySelector('.pq-modal-header').getBoundingClientRect(),
          f = el.querySelector('.pq-modal-footer').getBoundingClientRect(),
          b = el.querySelector('.pq-modal-body');
        return {
          top: d.top,
          bottom: d.bottom,
          header: h.top,
          footer: f.bottom,
          bodyWidth: b.clientWidth,
          scrollWidth: b.scrollWidth,
          height: globalThis.innerHeight,
        };
      });
      assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.height + 1, 'Modal fits viewport');
      assert.ok(
        bounds.header >= bounds.top && bounds.footer <= bounds.height,
        'Header and footer stay visible',
      );
      assert.ok(bounds.scrollWidth <= bounds.bodyWidth + 1, 'No horizontal modal overflow');
    }
  };
  const close = async () => {
    await modal.locator('.pq-modal-header .icon-button').click();
    await modal.waitFor({ state: 'hidden' });
  };
  const theme = async (dark) => {
    const toggle = page.getByRole('switch', { name: 'Dark theme' });
    if (((await toggle.getAttribute('aria-checked')) === 'true') !== dark) await toggle.click();
  };
  try {
    fs.mkdirSync(output, { recursive: true });
    page.on('pageerror', () => errors.push('Browser runtime error'));
    page.on('dialog', (dialog) => dialog.accept());
    await context.route('**/*', async (route) => {
      try {
        const request = route.request(),
          url = new URL(request.url());
        if (url.origin !== origin) return route.abort('blockedbyclient');
        if (url.pathname === '/api/weekly-plans/planning/confirm') {
          confirmations.push(request.postDataJSON());
          return mode === 'stale' || mode === 'toast-stress'
            ? route.fulfill({
                status: 409,
                json: {
                  code: 'STALE_PREVIEW',
                  message:
                    mode === 'toast-stress'
                      ? 'Synthetic review failure. '.repeat(30)
                      : 'Synthetic stale preview; review again.',
                },
              })
            : route.fulfill({
                status: 201,
                headers: privateHeaders,
                json: {
                  plans: [],
                  deletedPlanIds: [],
                  selectedWeekId: '',
                  changes: ['Synthetic confirmation'],
                },
              });
        }
        if (url.pathname === '/api/weekly-plans/planning/preview') {
          const command = request.postDataJSON();
          previewCommands.push(command);
          const response = await route.fetch();
          if (command.kind === 'import' && mode.startsWith('import-') && response.ok()) {
            const data = await response.json();
            data.canConfirm = mode === 'import-valid';
            data.issues =
              mode === 'import-valid'
                ? []
                : [
                    {
                      id: 'objective:synthetic',
                      code: 'IDENTITY_REQUIRED',
                      message: 'Synthetic identity conflict requires explicit resolution.',
                    },
                  ];
            return route.fulfill({ response, json: data });
          }
          return route.fulfill({ response });
        }
        if (
          !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
          !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname) &&
          url.pathname !== '/api/weekly-plans/import/preview'
        ) {
          writes.push(url.pathname);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      } catch {
        await route.abort().catch(() => {});
        errors.push('Browser fixture request failed');
      }
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = await json('backup/export'),
      weeks = await json('weekly-plans'),
      goals = await json('goals');
    assert.ok(weeks.length >= 2, 'Demonstration includes multiple weeks');
    const plan = await json('weekly-plans/' + weeks[0].id);
    const weekly = async () => {
      await page.goto(origin + '/app/weekly-plan?week=' + plan.id);
      await page.locator('.week-heading h2').waitFor();
      await page.locator('.day-navigation button').first().waitFor({ state: 'visible' });
    };
    await weekly();
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const dark of [true, false])
        await check(
          `Refinement task ${width} ${dark ? 'dark' : 'light'}: alignment, disclosures and switches`,
          async () => {
            await theme(dark);
            await page.getByRole('button', { name: 'New task', exact: true }).click();
            await modal
              .getByLabel('Task title', { exact: true })
              .fill('Synthetic refinement draft');
            await modal.locator('.period strong').waitFor();
            const date = await modal.getByLabel('Scheduled date', { exact: true }).boundingBox();
            const hours = await modal.getByLabel('Hours', { exact: true }).boundingBox();
            if (width > 600)
              assert.ok(
                Math.abs(date.y - hours.y) < 2,
                `Date and duration inputs align (${date.y} / ${hours.y})`,
              );
            const helper = await modal.locator('.date-help').boundingBox();
            assert.ok(
              helper.y >= date.y + date.height && helper.y - date.y - date.height < 10,
              'Date help stays directly below its field',
            );
            const goalsSummary = modal.locator('summary').filter({ hasText: 'Contributing goals' });
            assert.ok((await goalsSummary.innerText()).includes('0 selected'));
            await goalsSummary.focus();
            await page.keyboard.press('Enter');
            const choice = modal.locator('.goal-option input:not(:disabled)').first();
            await choice.waitFor();
            await choice.check();
            await goalsSummary.focus();
            await page.keyboard.press('Space');
            assert.equal(await choice.isVisible(), false);
            await page.waitForFunction(() =>
              globalThis.document
                .querySelector('pq-task-fields summary')
                .textContent.includes('1 selected'),
            );
            await goalsSummary.click();
            assert.equal(await choice.isChecked(), true);
            await goalsSummary.click();
            const additional = modal
              .locator('summary')
              .filter({ hasText: 'Additional task details' });
            await additional.click();
            const toggle = modal.getByRole('switch', { name: 'Optional task', exact: true });
            await toggle.waitFor();
            assert.equal(await toggle.getAttribute('aria-checked'), 'false');
            const idle = await toggle
              .locator('.switch-track')
              .evaluate((el) => globalThis.getComputedStyle(el).backgroundColor);
            const previewCount = previewCommands.length;
            await toggle.focus();
            await page.keyboard.press('Space');
            await page.waitForFunction(
              () =>
                globalThis.document
                  .querySelector('pq-switch button')
                  .getAttribute('aria-checked') === 'true',
            );
            await page.waitForTimeout(180);
            assert.notEqual(
              await toggle
                .locator('.switch-track')
                .evaluate((el) => globalThis.getComputedStyle(el).backgroundColor),
              idle,
            );
            await page.keyboard.press('Enter');
            await page.waitForFunction(
              () =>
                globalThis.document
                  .querySelector('pq-switch button')
                  .getAttribute('aria-checked') === 'false',
            );
            await toggle.click();
            await modal.getByLabel('Expected deliverable', { exact: true }).fill('Retained output');
            await additional.click();
            await additional.click();
            assert.equal(await toggle.getAttribute('aria-checked'), 'true');
            assert.equal(
              await modal.getByLabel('Expected deliverable', { exact: true }).inputValue(),
              'Retained output',
            );
            assert.equal(
              previewCommands.length,
              previewCount,
              'Switches do not review or save automatically',
            );
            if (width === 1280 && dark) {
              const deliverable = modal.getByLabel('Expected deliverable', { exact: true });
              await deliverable.evaluate((el) => (el.required = true));
              await deliverable.fill('');
              await additional.click();
              await modal.locator('.pq-modal-footer button[type=submit]').click();
              assert.equal(await additional.locator('..').getAttribute('open'), '');
              assert.equal(
                await additional.locator('..').evaluate((el) => el.classList.contains('has-error')),
                true,
              );
              assert.equal(
                previewCommands.length,
                previewCount,
                'Hidden invalid controls block preview',
              );
              await deliverable.fill('Corrected output');
              await deliverable.evaluate((el) => (el.required = false));
              assert.equal(
                await additional.locator('..').evaluate((el) => el.classList.contains('has-error')),
                false,
              );
              await page.evaluate(
                () => (globalThis.document.documentElement.style.fontSize = '200%'),
              );
              const scaled = await modal.getByLabel('Hours', { exact: true }).evaluate((el) => {
                const style = globalThis.getComputedStyle(el);
                return {
                  height: el.getBoundingClientRect().height,
                  needed: parseFloat(style.fontSize) * 1.6 + 18,
                };
              });
              assert.ok(scaled.height >= scaled.needed - 1, 'Compact inputs grow for 200% text');
              await frame();
              await page.evaluate(() =>
                globalThis.document.documentElement.style.removeProperty('font-size'),
              );
            }
            await frame();
            await modal
              .locator('.pq-modal-body')
              .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
            await page.screenshot({
              path: path.join(output, `task-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await close();
          },
        );
    }
    await check(
      'Authoritative summary, daily completion and production sidebar typography',
      async () => {
        const typography = await page
          .locator('.sidebar nav a')
          .first()
          .evaluate((el) => ({
            size: globalThis.getComputedStyle(el).fontSize,
            weight: globalThis.getComputedStyle(el).fontWeight,
          }));
        assert.deepEqual(typography, { size: '12px', weight: '500' });
        assert.equal(await page.locator('.player-strip,.today-toolbar,.workload').count(), 0);
        assert.equal(await page.getByText('Daily deliverables', { exact: true }).count(), 0);
        for (let i = 0; i < 7; i++) {
          const button = page.locator('.day-navigation button').nth(i),
            date = await button.getAttribute('aria-label');
          const tasks = plan.tasks.filter((t) => date.includes(t.date));
          assert.ok(
            date.includes(
              `${tasks.filter((t) => t.status === 'completed').length} of ${tasks.length} tasks completed`,
            ),
          );
        }
        assert.equal(
          await page.locator('.completion pq-badge').getAttribute('data-tone'),
          'success',
        );
        await page.locator('.capacity-line summary').click();
        assert.ok((await page.locator('.capacity-line').innerText()).includes('potential XP'));
        await page.locator('.capacity-line summary').click();
      },
    );
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const dark of [true, false])
        await check(
          `${width}×${height} ${dark ? 'dark' : 'light'} page and task modal`,
          async () => {
            await theme(dark);
            await page
              .locator('main')
              .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
            assert.equal(
              await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
              true,
            );
            await page.screenshot({
              path: path.join(output, `weekly-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            if (width === 1440) {
              await page.locator('.plan-grid').scrollIntoViewIfNeeded();
              await page.screenshot({
                path: path.join(output, `tasks-${dark ? 'dark' : 'light'}.png`),
              });
            }
            await page.getByRole('button', { name: 'New task', exact: true }).click();
            await modal.getByLabel('Task title', { exact: true }).waitFor();
            await frame();
            if (width === 1280) {
              await modal
                .locator('.pq-modal-body')
                .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
              await page.screenshot({
                path: path.join(output, `task-${dark ? 'dark' : 'light'}.png`),
              });
            }
            await close();
          },
        );
    }
    await page.setViewportSize({ width: 1366, height: 650 });
    await check('Week navigation, date browsing, Today and empty-week behavior', async () => {
      await page.getByRole('button', { name: 'Previous week', exact: true }).click();
      await page.waitForFunction(
        () => !globalThis.document.querySelector('.week-toolbar input').disabled,
      );
      await page.getByRole('button', { name: 'Next week', exact: true }).click();
      await page.waitForFunction(
        (id) =>
          globalThis.document.querySelector('#saved-week').value === id &&
          !globalThis.document.querySelector('.week-toolbar input').disabled,
        plan.id,
      );
      assert.equal(await page.locator('#saved-week').inputValue(), plan.id);
      await page.getByLabel('Browse by date').fill('2090-01-01');
      await page.getByLabel('Browse by date').dispatchEvent('change');
      await page.getByRole('heading', { name: 'Your week starts here' }).waitFor();
      await page.getByRole('button', { name: 'Today', exact: true }).click();
      await page.waitForFunction(
        () => !globalThis.document.querySelector('.week-toolbar input').disabled,
      );
      await page.locator('#saved-week').selectOption(plan.id);
      await page.waitForFunction(
        () => !globalThis.document.querySelector('.week-toolbar input').disabled,
      );
    });
    await check('Contextual plan actions and workload footer', async () => {
      await page.getByRole('button', { name: 'Weekly plan actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Manage workload', exact: true }).click();
      await frame();
      assert.ok(await modal.locator('pq-workload-editor').count());
      await close();
    });
    await check(
      'Task duration suggestions, custom XP, preview and unsaved-change protection',
      async () => {
        await page.getByRole('button', { name: 'New task', exact: true }).click();
        await modal.getByLabel('Task title', { exact: true }).fill('Synthetic UI draft');
        await modal.getByRole('button', { name: '1h 0m', exact: true }).click();
        await page.waitForFunction(
          () => globalThis.document.querySelector('dialog[open] input[max="1000"]').value === '10',
        );
        assert.equal(await modal.getByLabel('XP reward', { exact: true }).inputValue(), '10');
        await modal.getByLabel('XP reward', { exact: true }).fill('17');
        await modal.getByRole('button', { name: '1h 30m', exact: true }).click();
        assert.equal(await modal.getByLabel('XP reward', { exact: true }).inputValue(), '17');
        await modal.getByRole('button', { name: 'Use suggested XP', exact: true }).click();
        await page.waitForFunction(
          () => globalThis.document.querySelector('dialog[open] input[max="1000"]').value === '15',
        );
        assert.equal(await modal.getByLabel('XP reward', { exact: true }).inputValue(), '15');
        await modal.locator('.pq-modal-footer button[type=submit]').click();
        await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
        await frame();
        let prompted = false;
        page.removeAllListeners('dialog');
        page.once('dialog', async (dialog) => {
          prompted = true;
          await dialog.dismiss();
        });
        await modal.locator('.pq-modal-header .icon-button').click();
        assert.equal(prompted, true);
        assert.equal(await modal.isVisible(), true);
        page.on('dialog', (dialog) => dialog.accept());
        await close();
      },
    );
    await check('New plan drafts retain goals/tasks and fixed confirmation footer', async () => {
      await page.getByRole('button', { name: 'New plan', exact: true }).click();
      await modal.getByLabel('Choose a date in the week', { exact: true }).fill('2090-01-01');
      await page.waitForFunction(
        () => !globalThis.document.querySelector('dialog[open] button[type=submit]').disabled,
      );
      await modal.getByRole('button', { name: 'Add Weekly Goal', exact: true }).click();
      await modal.getByLabel('Goal title', { exact: true }).fill('Synthetic draft outcome');
      await modal.getByRole('button', { name: 'Add initial task', exact: true }).click();
      await modal.getByLabel('Task title', { exact: true }).fill('Synthetic draft task');
      await modal.locator('.pq-modal-footer button[type=submit]').click();
      await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
      const command = previewCommands.at(-1);
      assert.equal(command.plan.goals[0].title, 'Synthetic draft outcome');
      assert.equal(command.plan.tasks[0].title, 'Synthetic draft task');
      await frame();
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden' });
    });
    await check(
      'Weekly goal entry point uses dedicated linking and eligible week selection',
      async () => {
        const card = page.locator('pq-weekly-goals pq-goal-card').first();
        await card.getByRole('button', { name: 'Goal actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Link activities', exact: true }).click();
        await modal.getByRole('tab', { name: 'Activities', exact: true }).waitFor();
        await modal.locator('.task-option').first().waitFor();
        assert.equal(await modal.locator('pq-goal-fields').count(), 0);
        assert.equal(
          await modal.getByLabel('Task week', { exact: true }).locator('option').count(),
          1,
        );
        await frame();
        await close();
      },
    );
    const target = goals.find((g) => g.scope === 'research' && g.status !== 'archived');
    assert.ok(target, 'Research goal available');
    const openGoal = async (action) => {
      await page.goto(origin + '/app/goals?status=');
      await page
        .getByRole('group', { name: 'Goal status filters' })
        .getByRole('button', { name: 'All statuses', exact: true })
        .click();
      const card = page
        .locator('pq-goal-card')
        .filter({ has: page.getByRole('heading', { name: target.title, exact: true }) })
        .first();
      await card.getByRole('button', { name: 'Goal actions', exact: true }).click();
      await page.getByRole('menuitem', { name: action, exact: true }).click();
      if (action === 'Edit goal')
        await modal.locator('summary').filter({ hasText: 'Linked tasks' }).click();
      await modal.locator('pq-task-links-picker').waitFor();
      await modal.getByLabel('Task week', { exact: true }).waitFor();
    };
    await check('Edit goal retains comprehensive metadata and unchanged links', async () => {
      await openGoal('Edit goal');
      await modal.getByLabel('Goal title', { exact: true }).fill(target.title + ' · draft');
      await modal.getByText('Deadline and research context (optional)', { exact: true }).click();
      assert.equal(
        await modal.getByLabel('Due date (optional)', { exact: true }).inputValue(),
        target.targetDate ?? '',
      );
      await modal.locator('.pq-modal-footer button[type=submit]').click();
      await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
      const command = previewCommands.at(-1);
      assert.deepEqual(command.goal.linkedTaskIds, target.linkedTaskIds ?? []);
      assert.equal(command.goal.deliverable, target.deliverable ?? '');
      await frame();
      await close();
    });
    await check(
      'Link activities preserves selections across weeks/filters and saved metadata',
      async () => {
        await openGoal('Link activities');
        assert.equal(await modal.locator('pq-goal-fields').count(), 0);
        assert.equal(
          await modal.getByRole('textbox').count(),
          0,
          'No editable metadata text fields',
        );
        assert.equal(
          await modal.getByRole('searchbox').count(),
          1,
          'Only task search is editable text',
        );
        const selected = new Set(target.linkedTaskIds ?? []);
        for (const week of weeks.slice(0, 2)) {
          await modal.getByLabel('Task week', { exact: true }).selectOption(week.id);
          await modal.locator('.task-option').first().waitFor();
          const available = modal.locator('.task-option input:not(:checked)').first();
          if (await available.count()) {
            const label = await available.locator('..').innerText();
            await available.check();
            const sourcePlan = await json('weekly-plans/' + week.id);
            selected.add(
              week.weekId + ':' + sourcePlan.tasks.find((t) => label.startsWith(t.title)).id,
            );
          }
        }
        const lastWeek = await modal.getByLabel('Task week', { exact: true }).inputValue();
        await modal.getByLabel('Search tasks in selected week').fill('no matching synthetic title');
        await modal.getByLabel('Show activities').selectOption('selected');
        assert.equal(await modal.locator('.task-option').count(), 0);
        assert.equal(
          await modal.locator('.selection-count').innerText(),
          `${selected.size} selected`,
        );
        await modal.getByLabel('Search tasks in selected week').fill('');
        await modal.getByLabel('Show activities').selectOption('all');
        await modal.getByLabel('Task week', { exact: true }).selectOption(weeks[0].id);
        await modal.getByLabel('Task week', { exact: true }).selectOption(lastWeek);
        await modal.locator('.pq-modal-footer button[type=submit]').click();
        await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
        const command = previewCommands.at(-1);
        assert.deepEqual([...command.goal.linkedTaskIds].sort(), [...selected].sort());
        assert.equal(command.goal.title, target.title);
        for (const key of ['description', 'targetDate', 'relatedWeekId', 'relatedRoadmapLevel'])
          assert.equal(Object.hasOwn(command.goal, key), false, 'Unrelated metadata is omitted');
        assert.equal(Object.hasOwn(command.goal, 'scope'), false);
        assert.equal(Object.hasOwn(command.goal, 'weekId'), false);
        assert.equal(Object.hasOwn(command.goal, 'month'), false);
        assert.equal(
          (await modal.locator('[aria-label="Planning review"]').innerText()).includes(
            'Explicitly change goal scope/period',
          ),
          false,
        );
        assert.equal(command.goalVersion, target.editVersion);
        assert.equal(command.goalAction, undefined);
        assert.equal(
          await modal.getByRole('button', { name: 'Confirm links', exact: true }).isEnabled(),
          true,
        );
        await frame();
        await modal
          .locator('.pq-modal-body')
          .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
        await page.screenshot({ path: path.join(output, 'link-activities.png') });
        await page.setViewportSize({ width: 390, height: 844 });
        await frame();
        await page.screenshot({ path: path.join(output, 'link-activities-mobile.png') });
        await page.setViewportSize({ width: 1366, height: 650 });
        await modal.getByRole('button', { name: 'Save links', exact: true }).click();
        await modal.waitFor({ state: 'hidden' });
        assert.deepEqual(confirmations.at(-1).command.goal, command.goal);
      },
    );
    await check(
      'Stale confirmation retains draft and disables saving until another review',
      async () => {
        await openGoal('Edit goal');
        await modal.getByLabel('Goal title', { exact: true }).fill(target.title + ' stale draft');
        await modal.locator('.pq-modal-footer button[type=submit]').click();
        await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
        mode = 'stale';
        await modal.getByRole('button', { name: 'Confirm changes', exact: true }).click();
        await modal
          .locator('.pq-modal-body > p.warning')
          .filter({ hasText: 'Synthetic stale preview' })
          .waitFor();
        assert.equal(
          await modal.getByLabel('Goal title', { exact: true }).inputValue(),
          target.title + ' stale draft',
        );
        assert.equal(
          await modal.getByRole('button', { name: 'Save changes', exact: true }).count(),
          0,
        );
        // Error toasts use the approved top-right host; fixed footer Cancel stays accessible.
        await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
        await close();
        mode = 'normal';
      },
    );
    await weekly();
    for (const [width, height] of [
      [1280, 600],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const dark of [true, false])
        await check(
          `Refinement import ${width} ${dark ? 'dark' : 'light'}: file area, chevrons and switch review gating`,
          async () => {
            await theme(dark);
            await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
            await modal.locator('input[type=file]').waitFor();
            assert.equal(
              await modal.getByRole('button', { name: 'Review file', exact: true }).count(),
              1,
            );
            assert.equal(await modal.locator('input[type=file]').count(), 1);
            await page.screenshot({
              path: path.join(output, `file-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            const imported = {
              schemaVersion: 1,
              weekId: plan.weekId,
              startDate: plan.startDate,
              endDate: plan.endDate,
              title: plan.title,
              objectives: plan.objectives.length ? plan.objectives : ['Synthetic review outcome'],
              tasks: plan.tasks.map((t) =>
                Object.fromEntries(
                  [
                    'id',
                    'date',
                    'title',
                    'description',
                    'estimatedMinutes',
                    'xpReward',
                    'priority',
                    'isOptional',
                    'deliverable',
                  ]
                    .filter((k) => t[k] !== undefined)
                    .map((k) => [k, t[k]]),
                ),
              ),
            };
            mode = 'import-valid';
            const chooser = page.waitForEvent('filechooser');
            await modal.locator('.file-choice').click();
            await (
              await chooser
            ).setFiles({
              name: 'synthetic-refinement.json',
              mimeType: 'application/json',
              buffer: Buffer.from(JSON.stringify(imported)),
            });
            await modal.getByRole('button', { name: 'Review file again', exact: true }).waitFor();
            await page.waitForFunction(
              () =>
                !globalThis.document.querySelector('dialog[open] .pq-modal-footer .primary')
                  .disabled,
            );
            const summary = modal
              .locator('summary')
              .filter({ hasText: 'Merge settings & proposed changes' });
            await summary.click();
            assert.equal(
              await summary.evaluate((el) => globalThis.getComputedStyle(el).listStyleType),
              'none',
            );
            assert.equal(
              await summary.evaluate((el) => globalThis.getComputedStyle(el).display),
              'flex',
            );
            const arrowMargin = await summary.evaluate(
              (el) => globalThis.getComputedStyle(el, '::after').marginLeft,
            );
            assert.ok(
              arrowMargin === 'auto' || Number.parseFloat(arrowMargin) >= 0,
              'Trailing chevron uses available header space',
            );
            const toggle = modal.getByRole('switch', {
              name: 'Also apply the imported title and notes',
              exact: true,
            });
            const previews = previewCommands.length;
            await toggle.focus();
            await page.keyboard.press('Space');
            await page.waitForFunction(
              () =>
                globalThis.document.querySelector('dialog[open] .pq-modal-footer .primary')
                  .disabled,
            );
            assert.equal(previewCommands.length, previews);
            assert.equal(await toggle.getAttribute('aria-checked'), 'true');
            await summary.click();
            await summary.click();
            assert.equal(await toggle.getAttribute('aria-checked'), 'true');
            await frame();
            await close();
            mode = 'normal';
          },
        );
    }
    for (const [width, height] of [
      [1280, 600],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const dark of [true, false])
        await check(
          `Refinement notifications ${width} ${dark ? 'dark' : 'light'}: unobstructed modal actions`,
          async () => {
            await theme(dark);
            await openGoal('Edit goal');
            await modal
              .getByLabel('Goal title', { exact: true })
              .fill(target.title + ' notification draft');
            await modal.locator('.pq-modal-footer button[type=submit]').click();
            await modal.getByRole('heading', { name: 'Review before saving' }).waitFor();
            mode = 'toast-stress';
            await modal.getByRole('button', { name: 'Confirm changes', exact: true }).click();
            await page.locator('.toast-stack:popover-open').waitFor();
            const geometry = await modal.evaluate((el) => {
              const header = el.querySelector('.pq-modal-header').getBoundingClientRect(),
                toast = globalThis.document.querySelector('.toast-stack').getBoundingClientRect(),
                body = el.querySelector('.pq-modal-body').getBoundingClientRect(),
                footer = el.querySelector('.pq-modal-footer').getBoundingClientRect();
              const hit = (selector) => {
                const node = el.querySelector(selector),
                  box = node.getBoundingClientRect();
                return node.contains(
                  globalThis.document.elementFromPoint(
                    box.x + box.width / 2,
                    box.y + box.height / 2,
                  ),
                );
              };
              return {
                separate:
                  toast.top >= header.bottom - 1 &&
                  toast.bottom <= footer.top + 1 &&
                  footer.top >= body.bottom - 1,
                close: hit('.pq-modal-header .icon-button'),
                cancel: hit('.pq-modal-footer button'),
              };
            });
            assert.deepEqual(geometry, { separate: true, close: true, cancel: true });
            await frame();
            await page.screenshot({
              path: path.join(output, `notifications-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await close();
            await page.locator('.toast-stack:popover-open').waitFor();
            assert.equal(
              await page.locator('.toast-stack').evaluate((el) => el.closest('dialog') === null),
              true,
            );
            while (
              await page.getByRole('button', { name: 'Dismiss notification', exact: true }).count()
            ) {
              const count = await page.locator('.toast').count();
              await page
                .getByRole('button', { name: 'Dismiss notification', exact: true })
                .first()
                .click();
              await page.waitForFunction(
                (previous) => globalThis.document.querySelectorAll('.toast').length < previous,
                count,
              );
            }
            mode = 'normal';
            await weekly();
          },
        );
    }
    await check(
      'Import stages, prominent conflicts, review invalidation and fixed footer',
      async () => {
        await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
        await modal.locator('input[type=file]').waitFor();
        assert.equal(await modal.locator('input[type=file]').count(), 1);
        const imported = {
          schemaVersion: 1,
          weekId: plan.weekId,
          startDate: plan.startDate,
          endDate: plan.endDate,
          title: plan.title,
          objectives: plan.objectives.length ? plan.objectives : ['Synthetic review outcome'],
          tasks: plan.tasks.map((t) =>
            Object.fromEntries(
              [
                'id',
                'date',
                'title',
                'description',
                'estimatedMinutes',
                'xpReward',
                'priority',
                'isOptional',
                'deliverable',
              ]
                .filter((k) => t[k] !== undefined)
                .map((k) => [k, t[k]]),
            ),
          ),
          notes: plan.notes,
        };
        mode = 'import-conflict';
        await modal.locator('input[type=file]').setInputFiles({
          name: 'synthetic-week.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(imported)),
        });
        await modal.getByRole('heading', { name: 'Review required before confirming' }).waitFor();
        assert.equal(
          await modal.getByRole('button', { name: 'Continue to confirm' }).isDisabled(),
          true,
        );
        await modal
          .locator('select')
          .filter({ has: page.locator('option[value=preserve]') })
          .selectOption('preserve');
        assert.equal(
          await modal.getByRole('button', { name: 'Continue to confirm' }).isDisabled(),
          true,
        );
        mode = 'import-valid';
        await modal.getByRole('button', { name: 'Review file again' }).click();
        await page.waitForFunction(
          () =>
            !globalThis.document.querySelector('dialog[open] .pq-modal-footer .primary').disabled,
        );
        await frame();
        await modal
          .locator('.pq-modal-body')
          .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
        await page.screenshot({ path: path.join(output, 'import-review.png') });
        await page.setViewportSize({ width: 390, height: 844 });
        await frame();
        await page.screenshot({ path: path.join(output, 'import-review-mobile.png') });
        await page.setViewportSize({ width: 1366, height: 650 });
        await modal.getByRole('button', { name: 'Continue to confirm' }).click();
        await modal.getByRole('heading', { name: 'Ready to confirm' }).waitFor();
        assert.equal(await modal.getByRole('button', { name: 'Confirm import' }).isEnabled(), true);
        await frame();
        await modal.getByRole('button', { name: 'Back to review' }).click();
        await modal.getByText('Merge settings & proposed changes', { exact: true }).click();
        await modal.getByLabel('Import behavior').selectOption('metadata');
        await page.waitForFunction(
          () =>
            globalThis.document.querySelector('dialog[open] .pq-modal-footer .primary').disabled,
        );
        assert.equal(
          await modal.getByRole('button', { name: 'Continue to confirm' }).isDisabled(),
          true,
        );
        await close();
        mode = 'normal';
      },
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    assert.equal(
      digest((await json('backup/export')).data),
      digest(before.data),
      'Synthetic research unchanged',
    );
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          cases,
          previewCount: previewCommands.length,
          fixtureConfirmations: confirmations.length,
          researchRecordsUnchanged: true,
          errors,
          blockedWrites: writes,
        },
        null,
        2,
      ),
    );
    console.log(
      `PASS: ${cases.length} focused cases; research unchanged. Confirmation responses were browser fixtures.`,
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
      /* Revoke only this synthetic browser session. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
