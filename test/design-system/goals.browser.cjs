const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-04/refinements/regressions');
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
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [],
    writes = [],
    cases = [],
    previews = [],
    confirmations = [];
  let mode = 'normal';
  let privateHeaders = {};
  const frame = page.locator('pq-planning-editor dialog[open]');
  const check = async (name, run) => {
    if (process.env.PHDQ_GOAL_CASE && !new RegExp(process.env.PHDQ_GOAL_CASE, 'i').test(name))
      return;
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
    assert.equal(response.ok(), true, 'Synthetic API read succeeds');
    if (endpoint === 'goals') {
      const headers = response.headers();
      privateHeaders = Object.fromEntries(
        ['x-phdq-workspace', 'x-phdq-session'].map((key) => [key, headers[key]]),
      );
    }
    return response.json();
  };
  const close = async () => {
    await frame.locator('.pq-modal-header .icon-button').click();
    await frame.waitFor({ state: 'hidden' });
  };
  const setTheme = async (dark) => {
    const toggle = page.getByRole('switch', { name: 'Dark theme' });
    if (((await toggle.getAttribute('aria-checked')) === 'true') !== dark) await toggle.click();
  };
  const geometry = async () => {
    const result = await frame.evaluate((el) => {
      const panel = el.getBoundingClientRect(),
        header = el.querySelector('.pq-modal-header').getBoundingClientRect(),
        body = el.querySelector('.pq-modal-body'),
        footer = el.querySelector('.pq-modal-footer')?.getBoundingClientRect();
      const close = el.querySelector('.pq-modal-header .icon-button'),
        rect = close.getBoundingClientRect();
      return {
        fits:
          panel.left >= 0 &&
          panel.right <= globalThis.innerWidth + 1 &&
          panel.top >= 0 &&
          panel.bottom <= globalThis.innerHeight + 1,
        noOverflow: body.scrollWidth <= body.clientWidth + 1,
        close: close.contains(
          globalThis.document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
        ),
        header: header.top >= panel.top,
        footer: !footer || footer.bottom <= globalThis.innerHeight,
      };
    });
    assert.deepEqual(result, {
      fits: true,
      noOverflow: true,
      close: true,
      header: true,
      footer: true,
    });
  };
  const review = async (label) => {
    await frame.getByRole('button', { name: label, exact: true }).click();
    await frame.getByRole('heading', { name: 'Review before saving', exact: true }).waitFor();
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
          return mode === 'stale'
            ? route.fulfill({
                status: 409,
                json: {
                  code: 'STALE_PREVIEW',
                  message: 'Synthetic stale preview. Inspect and review again.',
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
          previews.push(request.postDataJSON());
          if (mode === 'field-error')
            return route.fulfill({
              status: 400,
              json: {
                code: 'VALIDATION_ERROR',
                message: 'Check the highlighted fields.',
                details: [{ field: 'goal.title', message: 'Choose a different goal title.' }],
              },
            });
          return route.continue();
        }
        if (
          !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
          !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
        ) {
          writes.push(url.pathname);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      } catch {
        errors.push('Browser fixture failed');
        await route.abort().catch(() => {});
      }
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    await page.getByRole('button', { name: /Total XP:/ }).waitFor();
    const before = await get('backup/export'),
      goals = await get('goals'),
      weeks = await get('weekly-plans'),
      levels = await get('roadmap');
    const target = goals.find(
      (goal) =>
        goal.scope === 'research' &&
        goal.status !== 'archived' &&
        goal.linkedTasks?.length &&
        !goal.title.startsWith('UX Review 04 persistence'),
    );
    assert.ok(target, 'Synthetic linked Research Goal exists');
    const goalPage = async () => {
      await page.goto(origin + '/app/goals?status=');
      await page
        .getByRole('group', { name: 'Goal status filters' })
        .getByRole('button', { name: 'All statuses', exact: true })
        .click();
      await page.locator('pq-goal-card').first().waitFor();
    };
    const card = (goal) =>
      page
        .locator('pq-goal-card')
        .filter({ has: page.getByRole('heading', { name: goal.title, exact: true }) })
        .first();
    const view = async (goal = target) => {
      await card(goal).getByRole('button', { name: 'View details', exact: true }).click();
      await frame.getByRole('heading', { name: goal.title, exact: true }).waitFor();
    };
    const edit = async () => {
      await view();
      await frame.getByRole('button', { name: 'Edit', exact: true }).click();
      await frame.getByLabel('Goal title', { exact: true }).waitFor();
    };
    await goalPage();
    await check(
      'Page status/type chips, search, scope badges and green task progress',
      async () => {
        assert.equal(await page.getByRole('combobox', { name: 'Status', exact: true }).count(), 0);
        for (const [label, value] of [
          ['Active', 'active'],
          ['Validated', 'completed'],
          ['Archived', 'archived'],
          ['All statuses', ''],
        ]) {
          await page
            .getByRole('group', { name: 'Goal status filters' })
            .getByRole('button', { name: label, exact: true })
            .click();
          await page.waitForFunction(
            (count) => globalThis.document.querySelectorAll('pq-goal-card').length === count,
            goals.filter((goal) => !value || goal.status === value).length,
          );
        }
        for (const type of ['Weekly', 'Monthly', 'Research', 'All']) {
          await page
            .getByRole('group', { name: 'Goal type filters' })
            .getByRole('button', { name: type, exact: true })
            .click();
          await page.waitForFunction(
            (count) => globalThis.document.querySelectorAll('pq-goal-card').length === count,
            type === 'All'
              ? goals.length
              : goals.filter((goal) => goal.scope === type.toLowerCase()).length,
          );
        }
        const colors = await page
          .locator('.goal-card .scope-label')
          .evaluateAll((nodes) => [
            ...new Set(nodes.map((el) => globalThis.getComputedStyle(el).color)),
          ]);
        assert.equal(colors.length, 3);
        assert.equal(await card(target).locator('pq-progress [data-tone="success"]').count(), 1);
        await page.getByLabel('Search goals', { exact: true }).fill(target.title);
        await page.waitForFunction(
          () => globalThis.document.querySelectorAll('pq-goal-card').length === 1,
        );
        await page.getByLabel('Search goals', { exact: true }).fill('');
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
          `Drawer ${width} ${dark ? 'dark' : 'light'}: tabs, edit, expansion and unsaved drafts`,
          async () => {
            await setTheme(dark);
            await view();
            await geometry();
            assert.equal(await frame.evaluate((el) => el.matches(':modal')), width <= 760);
            await frame.evaluate((el) => (el.dataset.reviewNode = 'same-drawer'));
            await page.screenshot({
              path: path.join(output, `overview-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await frame.getByRole('tab', { name: 'Activities', exact: true }).click();
            const group = frame.getByRole('group', { name: 'Goal activity status filters' });
            for (const [name, status] of [
              ['Completed', 'completed'],
              ['Pending', 'pending'],
              ['All', ''],
            ]) {
              await group.getByRole('button', { name, exact: true }).click();
              await page.waitForFunction(
                (count) => globalThis.document.querySelectorAll('.activity-task').length === count,
                (target.linkedTasks ?? []).filter((task) => !status || task.status === status)
                  .length,
              );
            }
            await frame.getByRole('tab', { name: 'Relationships', exact: true }).click();
            await frame.getByRole('button', { name: 'Edit', exact: true }).click();
            const title = frame.getByLabel('Goal title', { exact: true });
            await title.fill(target.title + ' · unsaved draft');
            assert.equal(await frame.getAttribute('data-review-node'), 'same-drawer');
            const linked = frame.locator('summary').filter({ hasText: 'Linked tasks' });
            await linked.waitFor();
            assert.ok((await linked.innerText()).includes(String(target.linkedTaskIds.length)));
            await linked.click();
            await linked.click();
            if (width > 760) {
              const size = (await frame.boundingBox()).width;
              await frame.getByRole('button', { name: 'Expand details', exact: true }).click();
              await page.waitForFunction(
                (previous) =>
                  globalThis.document.querySelector('dialog[open]').getBoundingClientRect().width >
                  previous,
                size,
              );
              assert.equal(await title.inputValue(), target.title + ' · unsaved draft');
              await frame.getByRole('button', { name: 'Collapse details', exact: true }).click();
            }
            await geometry();
            if (width === 1280) {
              await frame
                .locator('.pq-modal-body')
                .evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
              await page.screenshot({
                path: path.join(output, `edit-${dark ? 'dark' : 'light'}.png`),
              });
            }
            page.removeAllListeners('dialog');
            let prompted = false;
            page.once('dialog', async (dialog) => {
              prompted = true;
              await dialog.dismiss();
            });
            await frame.locator('.pq-modal-header .icon-button').click();
            assert.equal(prompted, true);
            assert.equal(await title.inputValue(), target.title + ' · unsaved draft');
            page.on('dialog', (dialog) => dialog.accept());
            await frame.getByRole('button', { name: 'Cancel', exact: true }).click();
            await frame.getByRole('heading', { name: target.title, exact: true }).waitFor();
            assert.equal(await frame.getAttribute('data-review-node'), 'same-drawer');
            assert.equal(
              await frame
                .getByRole('tab', { name: 'Relationships', exact: true })
                .getAttribute('aria-selected'),
              'true',
            );
            await close();
          },
        );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await goalPage();
    await check(
      'Create drawer: inline required errors, roadmap selector and explicit create labels',
      async () => {
        await page.getByRole('button', { name: 'New goal', exact: true }).click();
        await frame.getByLabel('Goal title', { exact: true }).waitFor();
        assert.equal(await frame.locator('form').getAttribute('novalidate'), '');
        const count = previews.length;
        await frame.getByRole('button', { name: 'Create goal', exact: true }).click();
        await frame.getByText('Goal title is required.', { exact: true }).waitFor();
        assert.equal(previews.length, count);
        assert.equal(
          await frame
            .getByLabel('Goal title', { exact: true })
            .evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        await frame.getByLabel('Goal title', { exact: true }).fill('Synthetic new goal');
        await frame.locator('summary').filter({ hasText: 'Deadline and research context' }).click();
        const roadmap = frame.getByLabel('Related roadmap level (optional)', { exact: true });
        await roadmap.waitFor();
        assert.equal(await roadmap.evaluate((el) => el.tagName), 'SELECT');
        assert.ok((await roadmap.locator('option').count()) >= levels.length + 1);
        await roadmap.selectOption(String(levels[0].levelNumber));
        await review('Create goal');
        assert.equal(previews.at(-1).goal.relatedRoadmapLevel, levels[0].levelNumber);
        assert.equal(
          await frame
            .getByRole('button', { name: 'Confirm goal creation', exact: true })
            .isEnabled(),
          true,
        );
        await frame.getByRole('button', { name: 'Confirm goal creation', exact: true }).click();
        await frame.waitFor({ state: 'hidden' });
      },
    );
    await goalPage();
    await check(
      'Server field errors retain draft, focus the field and preserve links during metadata edits',
      async () => {
        await edit();
        const title = frame.getByLabel('Goal title', { exact: true });
        await title.fill('Rejected synthetic title');
        mode = 'field-error';
        await frame.getByRole('button', { name: 'Save changes', exact: true }).click();
        await frame.getByText('Choose a different goal title.', { exact: true }).waitFor();
        assert.equal(await title.inputValue(), 'Rejected synthetic title');
        assert.equal(await title.getAttribute('aria-invalid'), 'true');
        assert.equal(await title.evaluate((el) => el === globalThis.document.activeElement), true);
        await title.fill('Corrected synthetic title');
        mode = 'normal';
        await review('Save changes');
        assert.deepEqual(previews.at(-1).goal.linkedTaskIds, target.linkedTaskIds);
        assert.equal(previews.at(-1).goalVersion, target.editVersion);
        assert.equal(
          await frame.getByRole('button', { name: 'Confirm changes', exact: true }).isEnabled(),
          true,
        );
        await frame.getByRole('button', { name: 'Confirm changes', exact: true }).click();
        await frame.getByRole('heading', { name: target.title, exact: true }).waitFor();
        await close();
      },
    );
    await check('Switching goals protects a dirty draft and keeps page context', async () => {
      await edit();
      await frame.getByLabel('Goal title', { exact: true }).fill('Keep this draft');
      const other = goals.find((goal) => goal.id !== target.id);
      page.removeAllListeners('dialog');
      let prompted = false;
      page.once('dialog', async (dialog) => {
        prompted = true;
        await dialog.dismiss();
      });
      await card(other).getByRole('button', { name: 'View details', exact: true }).click();
      assert.equal(prompted, true);
      assert.equal(
        await frame.getByLabel('Goal title', { exact: true }).inputValue(),
        'Keep this draft',
      );
      page.on('dialog', (dialog) => dialog.accept());
      await card(other).getByRole('button', { name: 'View details', exact: true }).click();
      await frame.getByRole('heading', { name: other.title, exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, '/app/goals');
      await close();
    });
    await check(
      'Inline activity editing: compact filters and cross-week selection persistence',
      async () => {
        await view();
        await frame.getByRole('button', { name: 'Link activities', exact: true }).click();
        await frame.getByRole('tab', { name: 'Activities', exact: true }).waitFor();
        assert.equal(await frame.evaluate((el) => el.matches(':modal')), false);
        assert.equal(
          await frame
            .getByRole('tab', { name: 'Activities', exact: true })
            .evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        assert.equal(await frame.locator('pq-goal-fields').count(), 0);
        const expected = new Set(target.linkedTaskIds);
        for (const week of weeks.slice(0, 2)) {
          await frame.getByLabel('Task week', { exact: true }).selectOption(week.id);
          const plan = await get('weekly-plans/' + week.id);
          const task = plan.tasks.find((task) => !expected.has(week.weekId + ':' + task.id));
          const ref = week.weekId + ':' + task.id;
          const choice = frame.locator('input[data-task-ref="' + ref + '"]');
          await choice.waitFor();
          await choice.check();
          expected.add(ref);
          await frame
            .getByRole('group', { name: 'Task status filters' })
            .getByRole('button', { name: 'Completed', exact: true })
            .click();
          await frame
            .getByRole('group', { name: 'Task status filters' })
            .getByRole('button', { name: 'All', exact: true })
            .click();
        }
        await frame
          .getByLabel('Search tasks in selected week', { exact: true })
          .fill('unmatched synthetic filter');
        await frame.getByLabel('Show activities', { exact: true }).selectOption('selected');
        await page.waitForFunction(
          () => globalThis.document.querySelectorAll('.task-option').length === 0,
        );
        assert.equal(
          await frame.locator('.selection-count').innerText(),
          expected.size + ' selected',
        );
        await frame.getByLabel('Search tasks in selected week', { exact: true }).fill('');
        await frame.getByLabel('Show activities', { exact: true }).selectOption('all');
        await review('Save links');
        const command = previews.at(-1);
        assert.deepEqual([...command.goal.linkedTaskIds].sort(), [...expected].sort());
        assert.deepEqual(Object.keys(command.goal).sort(), ['linkedTaskIds', 'title']);
        await geometry();
        await page.screenshot({ path: path.join(output, 'link-activities.png') });
        await frame.getByRole('button', { name: 'Confirm links', exact: true }).click();
        await frame.getByRole('button', { name: 'Link activities', exact: true }).waitFor();
        await close();
      },
    );
    await check(
      'Goal period promotion requires explicit resolution and another review',
      async () => {
        await edit();
        await frame.getByLabel('Goal type', { exact: true }).selectOption('weekly');
        await frame
          .getByLabel('Choose a date in the goal week', { exact: true })
          .fill('2070-01-05');
        await review('Save changes');
        assert.equal(
          await frame.getByRole('button', { name: 'Confirm changes', exact: true }).isDisabled(),
          true,
        );
        const resolution = frame.getByLabel('Resolution for this goal', { exact: true });
        await resolution.waitFor();
        await resolution.selectOption('research');
        assert.equal(
          await frame.getByRole('button', { name: 'Confirm changes', exact: true }).count(),
          0,
        );
        await review('Save changes');
        assert.ok(
          previews
            .at(-1)
            .goalResolutions.some(
              (item) =>
                item.goalId === target.id && item.action === 'promote' && item.scope === 'research',
            ),
        );
        await close();
      },
    );
    await check(
      'Validation and archive actions retain explicit review, distinct labels and destructive styling',
      async () => {
        await view();
        await frame.getByRole('button', { name: 'Goal secondary actions', exact: true }).click();
        await page
          .getByRole('menuitem', {
            name: target.completedAt ? 'Reopen goal' : 'Validate goal',
            exact: true,
          })
          .click();
        await review(target.completedAt ? 'Reopen goal' : 'Validate goal');
        assert.equal(
          await frame
            .getByRole('button', {
              name: target.completedAt ? 'Confirm reopening' : 'Confirm validation',
              exact: true,
            })
            .isEnabled(),
          true,
        );
        assert.equal(previews.at(-1).goalAction, target.completedAt ? 'reopen' : 'complete');
        await frame.getByRole('button', { name: 'Cancel', exact: true }).click();
        await frame.getByRole('button', { name: 'Goal secondary actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Archive goal', exact: true }).click();
        assert.equal(
          await frame
            .getByRole('button', { name: 'Archive goal', exact: true })
            .evaluate((el) => el.classList.contains('destructive')),
          true,
        );
        await review('Archive goal');
        assert.equal(
          await frame
            .getByRole('button', { name: 'Confirm archive', exact: true })
            .evaluate((el) => el.classList.contains('destructive')),
          true,
        );
        await close();
      },
    );
    const plan = await get('weekly-plans/' + weeks[0].id);
    const weekly = async () => {
      await page.goto(origin + '/app/weekly-plan?week=' + plan.id);
      await page.locator('.week-heading h2').waitFor();
      await page.waitForFunction(
        () => !globalThis.document.querySelector('.week-toolbar input').disabled,
      );
    };
    await weekly();
    await check('Weekly task Link to goals is a focused relationship-only modal', async () => {
      const task = plan.tasks.find((task) => task.status === 'completed') ?? plan.tasks[0];
      const index = Math.round(
        (Date.parse(task.date + 'T12:00:00Z') - Date.parse(plan.startDate + 'T12:00:00Z')) /
          86400000,
      );
      await page.locator('.day-navigation button').nth(index).click();
      const taskCard = page
        .locator('pq-plan-task')
        .filter({ has: page.getByRole('heading', { name: task.title, exact: true }) });
      await taskCard.getByRole('button', { name: 'Task actions', exact: true }).click();
      if (task.status === 'completed')
        assert.equal(
          await page.getByRole('menuitem', { name: 'Reschedule task', exact: true }).isDisabled(),
          true,
        );
      await page.getByRole('menuitem', { name: 'Link to goal', exact: true }).click();
      await frame.getByRole('heading', { name: 'Link to goals', exact: true }).waitFor();
      assert.equal(await frame.locator('pq-task-fields').count(), 0);
      await page.waitForFunction(
        () => !globalThis.document.querySelector('pq-goal-picker input[type=search]').disabled,
      );
      const existing = goals
        .filter((goal) => goal.linkedTaskIds?.includes(plan.weekId + ':' + task.id))
        .map((goal) => goal.id);
      for (const id of existing)
        assert.equal(await frame.locator('input[data-goal-id="' + id + '"]').isChecked(), true);
      const extra = goals.find(
        (goal) =>
          goal.scope === 'research' && goal.status !== 'archived' && !existing.includes(goal.id),
      );
      assert.ok(extra);
      await frame.locator('input[data-goal-id="' + extra.id + '"]').check();
      await frame
        .getByRole('group', { name: 'Contributing goal type filters' })
        .getByRole('button', { name: 'Weekly', exact: true })
        .click();
      await frame
        .getByRole('group', { name: 'Contributing goal type filters' })
        .getByRole('button', { name: 'Research', exact: true })
        .click();
      assert.equal(await frame.locator('input[data-goal-id="' + extra.id + '"]').isChecked(), true);
      await review('Save links');
      const command = previews.at(-1);
      assert.deepEqual(Object.keys(command.task), ['goalIds']);
      assert.deepEqual([...command.task.goalIds].sort(), [...existing, extra.id].sort());
      assert.equal(command.taskId, task.id);
      assert.equal(command.editVersion, plan.editVersion);
      await page.screenshot({ path: path.join(output, 'link-goals.png') });
      await frame.getByRole('button', { name: 'Confirm links', exact: true }).click();
      await frame.waitFor({ state: 'hidden' });
    });
    await weekly();
    await check('Weekly and Quick create entry points use the same goal drawer', async () => {
      await page
        .locator('pq-weekly-goals')
        .getByRole('button', { name: 'Add goal', exact: true })
        .click();
      await frame.getByLabel('Goal title', { exact: true }).waitFor();
      assert.equal(await frame.getByLabel('Goal type', { exact: true }).inputValue(), 'weekly');
      await close();
      await page.getByRole('button', { name: 'Quick create', exact: false }).click();
      await page
        .getByRole('menuitem', { name: /New goal/i })
        .first()
        .click();
      await frame.getByLabel('Goal title', { exact: true }).waitFor();
      assert.equal(await frame.evaluate((el) => el.classList.contains('pq-drawer')), true);
      await close();
    });
    await check(
      'Collapsed required fields expand with inline validation and retained plan drafts',
      async () => {
        await page.getByRole('button', { name: 'New plan', exact: true }).click();
        await frame.getByLabel('Choose a date in the week', { exact: true }).fill('2070-01-05');
        await page.waitForFunction(
          () => !globalThis.document.querySelector('dialog[open] button[type=submit]').disabled,
        );
        await frame.getByRole('button', { name: 'Add Weekly Goal', exact: true }).click();
        const summary = frame.locator('.draft-item summary').first();
        await summary.click();
        const count = previews.length;
        await frame.getByRole('button', { name: 'Review new plan', exact: true }).click();
        await frame.getByText('Goal title is required.', { exact: true }).waitFor();
        assert.equal(await summary.locator('..').getAttribute('open'), '');
        assert.equal(previews.length, count);
        assert.equal(
          await frame
            .getByLabel('Goal title', { exact: true })
            .evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        await frame.getByLabel('Goal title', { exact: true }).fill('Retained initial outcome');
        await summary.click();
        await summary.click();
        assert.equal(
          await frame.getByLabel('Goal title', { exact: true }).inputValue(),
          'Retained initial outcome',
        );
        await close();
      },
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    assert.equal(
      digest((await get('backup/export')).data),
      digest(before.data),
      'Research unchanged',
    );
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          cases,
          readOnlyPreviews: previews.length,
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
      `PASS: ${cases.length} focused goal cases; research unchanged; confirmations were browser fixtures.`,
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
      /* Only this synthetic browser session. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
