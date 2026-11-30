// All records belong to auth.browser.cjs's disposable UUID database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async ({ t, page, b, api, go, ok, screenshotDir }) => {
  const dialog = () => page.locator('pq-planning-editor dialog[open]');
  const dismiss = () =>
    page
      .getByRole('button', { name: 'Dismiss notification', exact: true })
      .evaluateAll((buttons) => buttons.forEach((button) => button.click()));
  const save = async (scope, label) => {
    await scope.getByRole('button', { name: label, exact: true }).click();
    await scope.waitFor({ state: 'hidden' });
    await dismiss();
  };
  const confirmPlanning = async () => {
    await dialog().getByRole('button', { name: 'Review changes', exact: true }).click();
    try {
      await dialog().getByRole('region', { name: 'Planning review' }).waitFor();
    } catch (error) {
      const message = await page.evaluate(() =>
        globalThis.ng.getComponent(globalThis.document.querySelector('pq-planning-editor')).error(),
      );
      throw Error('Planning preview did not become available: ' + message, { cause: error });
    }
    await save(dialog(), 'Confirm planning changes');
  };
  const taskCard = (title) =>
    page
      .locator('pq-plan-task')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const taskAction = async (title, label) => {
    await taskCard(title).getByRole('button', { name: 'Task actions', exact: true }).click();
    await page.getByRole('menuitem', { name: label, exact: true }).click();
    await dialog().waitFor();
  };
  const goalCard = (title) =>
    page
      .locator('pq-goal-card')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const goalAction = async (title, label) => {
    await goalCard(title).getByRole('button', { name: 'Goal actions', exact: true }).click();
    await page.getByRole('menuitem', { name: label, exact: true }).click();
    await dialog().waitFor();
  };
  const week = async (plan, date) => {
    await go(page, 'weekly-plan?week=' + plan.id);
    await page.getByRole('button', { name: 'Edit Plan', exact: true }).waitFor();
    if (date) {
      const index = Math.round(
        (Date.parse(date + 'T12:00:00Z') - Date.parse(plan.startDate + 'T12:00:00Z')) / 86400000,
      );
      await page.locator('.day-navigation button').nth(index).click();
    }
  };
  const freshPlan = async () => ok(await api(page, '/weekly-plans/' + plan.id));
  const findGoal = async () =>
    ok(await api(page, '/goals')).find((row) => row.title === 'M3 weekly outcome');
  const skillDrawer = () => page.locator('#skill-details');
  const openSkill = async () => {
    await go(page, 'skills');
    await page.locator('#skill-node-' + skill.id).click();
    await skillDrawer()
      .getByRole('heading', { name: 'M3 evidence practice', exact: true })
      .waitFor();
  };
  let plan, goal, task, movable, category, skill, supervisor, meeting, cp, stopped;
  const baselineB = ok(await api(b, '/backup/export'));
  const baselineBData = JSON.stringify(baselineB.data);
  async function check(name, work) {
    let failure;
    await t.test(name, async () => {
      try {
        await work();
      } catch (error) {
        failure = error;
        throw error;
      }
    });
    if (failure)
      throw Error('Dependent editor scenarios stopped after: ' + name, { cause: failure });
  }

  await check(
    'research editors: manual plan metadata, weekly goal and linked task create/edit',
    async () => {
      await go(page, 'weekly-plan');
      await page.getByRole('button', { name: 'New Plan', exact: true }).click();
      await dialog().getByLabel('Choose a date in the week').fill('2026-11-22');
      await dialog().getByLabel('Plan title', { exact: true }).fill('M3 editor week');
      await confirmPlanning();
      plan = ok(await api(page, '/weekly-plans')).find((row) => row.weekId === '2026-11-22');
      assert.ok(plan);
      await week(plan, '2026-11-22');
      await page.getByRole('button', { name: 'Edit Plan', exact: true }).click();
      await dialog()
        .getByLabel('Plan notes', { exact: true })
        .fill('Verified through authenticated planning');
      await confirmPlanning();
      assert.equal((await freshPlan()).notes, 'Verified through authenticated planning');
      let releaseCalendar;
      const calendarRequests = [];
      const calendarGate = new Promise((resolve) => {
        releaseCalendar = resolve;
      });
      await page.route('**/api/gamification/summary', (route) => {
        const work = (async () => {
          const response = await route.fetch();
          await calendarGate;
          await route.fulfill({ response });
        })();
        calendarRequests.push(work);
        return work;
      });
      try {
        // Goal creation must not depend on the optional header summary arriving first.
        await go(page, 'goals');
        await page.getByRole('button', { name: 'New goal', exact: true }).click();
        assert.equal(
          await page.evaluate(() =>
            globalThis.ng
              .getComponent(globalThis.document.querySelector('pq-planning-editor'))
              .date(),
          ),
          '',
        );
        await dialog().getByLabel('Goal type', { exact: true }).selectOption('weekly');
        await dialog().getByLabel('Choose a date in the goal week').fill('2026-11-22');
        await dialog().getByLabel('Goal title', { exact: true }).fill('M3 weekly outcome');
        await confirmPlanning();
      } finally {
        releaseCalendar();
        await Promise.all(calendarRequests);
        await page.unroute('**/api/gamification/summary');
      }
      goal = await findGoal();
      assert.equal(goal.weekId, '2026-11-22');
      await week(plan, '2026-11-23');
      await page.getByRole('button', { name: 'New Task', exact: true }).click();
      await dialog().getByLabel('Task title', { exact: true }).fill('M3 linked reading');
      await dialog().getByLabel('Scheduled date', { exact: true }).fill('2026-11-23');
      await dialog()
        .getByRole('checkbox', { name: /M3 weekly outcome/ })
        .check();
      await confirmPlanning();
      task = (await freshPlan()).tasks.find((row) => row.title === 'M3 linked reading');
      assert.ok(task);
      assert.ok((await findGoal()).linkedTaskIds.includes(plan.weekId + ':' + task.id));
      await week(plan, '2026-11-23');
      await taskAction(task.title, 'Edit task');
      await dialog()
        .getByLabel('Description (optional)', { exact: true })
        .fill('A detailed optional description');
      await confirmPlanning();
      assert.equal(
        (await freshPlan()).tasks.find((row) => row.id === task.id).description,
        'A detailed optional description',
      );
    },
  );
  await check(
    'research editors: duplicate, reschedule and eligible deletion preserve stable task references',
    async () => {
      await week(plan, '2026-11-23');
      await page.getByRole('button', { name: 'New Task', exact: true }).click();
      await dialog().getByLabel('Task title', { exact: true }).fill('M3 movable reading');
      await dialog().getByLabel('Scheduled date', { exact: true }).fill('2026-11-23');
      await confirmPlanning();
      movable = (await freshPlan()).tasks.find((row) => row.title === 'M3 movable reading');
      await taskAction(movable.title, 'Duplicate task');
      await dialog().getByLabel('Task title', { exact: true }).fill('M3 disposable copy');
      await confirmPlanning();
      const copy = (await freshPlan()).tasks.find((row) => row.title === 'M3 disposable copy');
      assert.ok(copy);
      assert.notEqual(copy.id, movable.id);
      await taskAction(copy.title, 'Delete task');
      await dialog()
        .getByRole('checkbox', { name: 'I confirm deletion of this eligible record.' })
        .check();
      await confirmPlanning();
      assert.equal(
        (await freshPlan()).tasks.some((row) => row.id === copy.id),
        false,
      );
      await taskAction(movable.title, 'Reschedule task');
      await dialog().getByLabel('Destination date', { exact: true }).fill('2026-11-30');
      await confirmPlanning();
      assert.equal(
        (await freshPlan()).tasks.some((row) => row.id === movable.id),
        false,
      );
      const destination = ok(await api(page, '/weekly-plans')).find(
        (row) => row.weekId === '2026-11-29',
      );
      assert.ok(destination);
      assert.ok(
        ok(await api(page, '/weekly-plans/' + destination.id)).tasks.some(
          (row) => row.title === 'M3 movable reading',
        ),
      );
    },
  );
  await check(
    'research editors: focus correction/application, completion prompt and immutable task XP through reopening',
    async () => {
      const before = ok(await api(page, '/gamification/summary')).totalXp;
      await go(page, 'focus');
      await page.getByLabel('Timer mode', { exact: true }).selectOption('stopwatch');
      await page.getByLabel('Task week (optional)', { exact: true }).selectOption(plan.id);
      await page
        .getByLabel('Weekly task', { exact: true })
        .selectOption(plan.weekId + ':' + task.id);
      await page.getByRole('button', { name: 'Start focus', exact: true }).click();
      await page.getByRole('button', { name: 'Stop session', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Stop session', exact: true }).click();
      const application = page.getByRole('dialog', { name: 'Review stopped session', exact: true });
      await application.getByLabel('Effective duration (whole minutes)', { exact: true }).fill('3');
      await save(application, 'Confirm apply time to task');
      await page
        .getByRole('heading', { name: 'Time applied. Finish this task?', exact: true })
        .waitFor();
      assert.equal((await freshPlan()).tasks.find((row) => row.id === task.id).actualMinutes, 3);
      assert.equal(ok(await api(page, '/gamification/summary')).totalXp, before);
      stopped = ok(await api(page, '/focus-sessions?limit=50')).items.find(
        (row) => row.taskRef === plan.weekId + ':' + task.id && row.appliedAt,
      );
      assert.ok(stopped);
      await page.getByRole('button', { name: 'Complete task', exact: true }).click();
      await page
        .getByRole('heading', { name: 'Time applied. Finish this task?', exact: true })
        .waitFor({ state: 'hidden' });
      const rewarded = ok(await api(page, '/gamification/summary')).totalXp;
      assert.equal(rewarded, before + task.xpReward);
      await week(plan, '2026-11-23');
      await taskCard(task.title).getByRole('button', { name: 'Reopen task', exact: true }).click();
      await taskCard(task.title)
        .getByRole('button', { name: 'Complete task', exact: true })
        .waitFor();
      assert.equal(ok(await api(page, '/gamification/summary')).totalXp, rewarded);
      await taskCard(task.title)
        .getByRole('button', { name: 'Complete task', exact: true })
        .click();
      await taskCard(task.title)
        .getByRole('button', { name: 'Reopen task', exact: true })
        .waitFor();
      assert.equal(ok(await api(page, '/gamification/summary')).totalXp, rewarded);
      const repeated = ok(
        await api(
          page,
          '/focus-sessions/' + stopped.sessionId + '/apply-time',
          { confirm: true, effectiveMinutes: 3, expectedActualMinutes: 0 },
          { headers: { 'If-Match': JSON.stringify(stopped.editVersion) } },
        ),
        201,
      );
      assert.ok(repeated.appliedAt);
      assert.equal((await freshPlan()).tasks.find((row) => row.id === task.id).actualMinutes, 3);
      goal = await findGoal();
      assert.equal(goal.progress.percentage, 100);
      assert.equal(goal.status, 'active');
    },
  );
  await check(
    'research editors: goal validation/reopening and manual roadmap title/year/checkpoint progression',
    async () => {
      await go(page, 'goals');
      await page.getByRole('button', { name: 'Weekly', exact: true }).click();
      await page.getByLabel('Goal week', { exact: true }).fill('2026-11-22');
      await page.getByLabel('Goal week', { exact: true }).blur();
      await page.getByLabel('Status', { exact: true }).selectOption('');
      await goalAction(goal.title, 'Edit goal');
      await dialog().getByLabel('Description', { exact: true }).fill('An edited weekly outcome');
      await confirmPlanning();
      assert.equal((await findGoal()).description, 'An edited weekly outcome');
      await goalAction(goal.title, 'Validate goal');
      await confirmPlanning();
      assert.ok((await findGoal()).completedAt);
      await goalAction(goal.title, 'Reopen goal');
      await confirmPlanning();
      assert.equal((await findGoal()).completedAt, null);
      assert.equal((await findGoal()).progress.percentage, 100);
      await go(page, 'roadmap');
      await page.getByRole('button', { name: 'Edit Year 1 title', exact: true }).click();
      const year = page.getByRole('dialog', { name: 'Edit Year 1 title', exact: true });
      await year.getByLabel('Year title', { exact: true }).fill('M3 foundations');
      await save(year, 'Save year title');
      assert.equal(ok(await api(page, '/roadmap/1')).yearTitle, 'M3 foundations');
      await page
        .getByRole('button', { name: 'Open level 0: Preparation Camp', exact: true })
        .click();
      const chapter = page.getByRole('dialog', { name: /^0 \// });
      await chapter.getByLabel('Level title', { exact: true }).fill('M3 Preparation Camp');
      await chapter.getByRole('button', { name: 'Save title & description', exact: true }).click();
      await chapter
        .getByRole('heading', { name: '0 / M3 Preparation Camp', exact: true })
        .waitFor();
      cp = ok(await api(page, '/roadmap/0')).checkpoints[0];
      await chapter.locator('details').first().locator('summary').click();
      await chapter.getByRole('checkbox', { name: new RegExp(goal.title) }).check();
      await chapter.getByRole('button', { name: 'Save goal links', exact: true }).first().click();
      await chapter.getByText('Progress: 100%', { exact: true }).waitFor();
      assert.equal(ok(await api(page, '/roadmap/0')).checkpoints[0].progress.percentage, 100);
      assert.equal(ok(await api(page, '/roadmap/0')).checkpoints[0].completed, false);
      await chapter
        .getByLabel('Evidence / reference note', { exact: true })
        .first()
        .fill('Explicit synthetic acceptance');
      await chapter
        .getByRole('button', { name: 'Validate checkpoint', exact: true })
        .first()
        .click();
      await chapter
        .getByRole('button', { name: 'Correct: undo validation', exact: true })
        .waitFor();
      await chapter
        .getByRole('checkbox', { name: 'I confirm Preparation Camp is complete.', exact: true })
        .check();
      await chapter.getByRole('button', { name: 'Complete Preparation Camp', exact: true }).click();
      await chapter.getByText('Preparation complete.', { exact: false }).waitFor();
      await chapter.getByRole('button', { name: 'Close', exact: true }).click();
      assert.equal(ok(await api(page, '/roadmap/0')).status, 'completed');
      await page.getByRole('button', { name: /Open level 1:/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    },
  );
  await check(
    'research editors: category and skill create/edit, prerequisites and explicit proficiency',
    async () => {
      await go(page, 'skills');
      await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
      const categories = page.getByRole('dialog', { name: 'Skill categories', exact: true });
      await categories.getByRole('button', { name: 'Add category', exact: true }).click();
      const categoryEditor = page.getByRole('dialog', { name: 'Add category', exact: true });
      await categoryEditor.getByLabel('Category name', { exact: true }).fill('M3 methods');
      await save(categoryEditor, 'Save category');
      if (await categories.isVisible())
        await categories.getByRole('button', { name: 'Close', exact: true }).click();
      category = ok(await api(page, '/research-skills')).categories.find(
        (row) => row.name === 'M3 methods',
      );
      assert.ok(category);
      await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
      await categories
        .locator('.category-row')
        .filter({ has: page.getByText('M3 methods', { exact: true }) })
        .getByRole('button', { name: 'Edit category', exact: true })
        .click();
      const categoryEdit = page.getByRole('dialog', { name: 'Edit category', exact: true });
      await categoryEdit
        .getByLabel('Category description', { exact: true })
        .fill('Synthetic methods');
      await save(categoryEdit, 'Save category');
      assert.equal(
        ok(await api(page, '/research-skills')).categories.find((row) => row.id === category.id)
          .description,
        'Synthetic methods',
      );
      await page.getByRole('button', { name: 'Add skill', exact: true }).click();
      const editor = page.getByRole('dialog', { name: 'Add skill', exact: true });
      await editor.getByLabel('Skill name', { exact: true }).fill('M3 evidence practice');
      await editor.getByLabel(/^Skill category/).selectOption(category.id);
      await editor.getByRole('checkbox', { name: /^Academic Search \/ Level / }).check();
      await save(editor, 'Save skill');
      skill = ok(await api(page, '/research-skills')).skills.find(
        (row) => row.name === 'M3 evidence practice',
      );
      assert.ok(skill.prerequisiteIds.length);
      await openSkill();
      await skillDrawer().getByRole('button', { name: 'Edit skill', exact: true }).click();
      const edit = page.getByRole('dialog', { name: 'Edit skill', exact: true });
      await edit
        .getByLabel('Skill description', { exact: true })
        .fill('Evidence-led research practice');
      await save(edit, 'Save skill');
      await skillDrawer().getByRole('button', { name: 'Confirm proficiency', exact: true }).click();
      const proficiency = page.getByRole('dialog', { name: 'Confirm proficiency', exact: true });
      await proficiency.getByLabel(/^Confirmed proficiency level/).selectOption('2');
      await proficiency
        .getByRole('checkbox', {
          name: 'I confirm this proficiency assessment manually.',
          exact: true,
        })
        .check();
      await save(proficiency, 'Save proficiency');
      skill = ok(await api(page, '/research-skills/' + skill.id));
      assert.equal(skill.proficiency, 2);
      assert.equal(skill.description, 'Evidence-led research practice');
    },
  );
  await check(
    'research editors: skill activity/evidence editors, keyboard tabs and safe conflict retention',
    async () => {
      await openSkill();
      await skillDrawer().getByRole('tab', { name: 'Activities', exact: true }).click();
      await skillDrawer().getByRole('button', { name: 'Link activity', exact: true }).click();
      const activity = page.getByRole('dialog', { name: 'Link activity', exact: true });
      await activity.getByLabel(/^Activity source type/).selectOption('research_goal');
      await activity.getByLabel(/^Research goal/).selectOption(goal.id);
      await save(activity, 'Save activity links');
      await skillDrawer().getByRole('tab', { name: 'Evidence', exact: true }).click();
      await skillDrawer().getByRole('button', { name: 'Add evidence', exact: true }).click();
      const evidence = page.getByRole('dialog', { name: 'Add evidence', exact: true });
      await evidence.getByLabel('Evidence title', { exact: true }).fill('M3 research note');
      await evidence
        .getByLabel('Evidence description', { exact: true })
        .fill('Structured synthetic evidence');
      await save(evidence, 'Save evidence');
      skill = ok(await api(page, '/research-skills/' + skill.id));
      assert.equal(skill.associations.length, 1);
      assert.equal(skill.evidence.length, 1);
      await skillDrawer().getByRole('button', { name: 'Edit evidence', exact: true }).click();
      const editEvidence = page.getByRole('dialog', { name: 'Edit evidence', exact: true });
      await editEvidence
        .getByLabel('Evidence description', { exact: true })
        .fill('Revised synthetic evidence');
      await save(editEvidence, 'Save evidence');
      await skillDrawer().getByRole('tab', { name: 'History', exact: true }).click();
      await page.keyboard.press('Home');
      await skillDrawer().locator('#skill-tab-overview[aria-selected="true"]').waitFor();
      assert.equal(
        await skillDrawer()
          .getByRole('tab', { name: 'Overview', exact: true })
          .getAttribute('aria-selected'),
        'true',
      );
      await skillDrawer().getByRole('button', { name: 'Edit skill', exact: true }).click();
      const editor = page.getByRole('dialog', { name: 'Edit skill', exact: true });
      await editor
        .getByLabel('Skill description', { exact: true })
        .fill('Retain my conflicting draft');
      const current = ok(await api(page, '/research-skills/' + skill.id));
      ok(
        await api(
          page,
          '/research-skills/' + skill.id,
          {
            name: current.name,
            categoryId: current.categoryId,
            description: 'Concurrent authenticated update',
            prerequisiteIds: current.prerequisiteIds,
            sortOrder: current.sortOrder,
          },
          { method: 'PATCH', headers: { 'If-Match': JSON.stringify(current.editVersion) } },
        ),
      );
      await editor.getByRole('button', { name: 'Save skill', exact: true }).click();
      await editor.getByRole('alert', { name: 'Unsaved conflicting draft', exact: true }).waitFor();
      assert.equal(
        await editor.getByLabel('Skill description', { exact: true }).inputValue(),
        'Retain my conflicting draft',
      );
      await editor.getByRole('button', { name: 'Discard draft and reload', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      assert.equal(
        ok(await api(page, '/research-skills/' + skill.id)).description,
        'Concurrent authenticated update',
      );
      await dismiss();
    },
  );
  await check(
    'research editors: supervisor creation/edit and meeting scheduling with goals/checkpoints/notes',
    async () => {
      await go(page, 'supervisor-meetings');
      await page.getByRole('button', { name: 'Supervisors', exact: true }).click();
      await page.getByRole('button', { name: 'Add supervisor', exact: true }).click();
      const supervisorEditor = page.getByRole('dialog', { name: 'Add supervisor', exact: true });
      await supervisorEditor.getByLabel('Name', { exact: true }).fill('M3 supervisor');
      await supervisorEditor
        .getByLabel('Email (optional)', { exact: true })
        .fill('supervisor@example.test');
      await save(supervisorEditor, 'Save supervisor');
      supervisor = ok(await api(page, '/supervisors')).find((row) => row.name === 'M3 supervisor');
      assert.ok(supervisor);
      const profile = page
        .locator('pq-card')
        .filter({ has: page.getByRole('heading', { name: 'M3 supervisor', exact: true }) });
      await profile.getByRole('button', { name: 'Edit supervisor', exact: true }).click();
      const edit = page.getByRole('dialog', { name: 'Edit supervisor', exact: true });
      await edit
        .getByLabel('Institution (optional)', { exact: true })
        .fill('Synthetic Research Institute');
      await save(edit, 'Save supervisor');
      await page.getByRole('button', { name: 'Schedule meeting', exact: true }).click();
      const schedule = page.getByRole('dialog', { name: 'Schedule meeting', exact: true });
      await schedule
        .getByLabel('Meeting title', { exact: true })
        .fill('M3 literature conversation');
      await schedule.getByLabel(/^Date and time/).fill('2026-11-30T10:00');
      await schedule.getByLabel('M3 supervisor', { exact: true }).check();
      await schedule.locator('summary').filter({ hasText: 'Research goals' }).click();
      await schedule.getByRole('checkbox', { name: new RegExp(goal.title) }).check();
      await schedule.locator('summary').filter({ hasText: 'Roadmap checkpoints' }).click();
      await schedule
        .locator('details')
        .filter({ hasText: 'Roadmap checkpoints' })
        .getByRole('checkbox')
        .first()
        .check();
      await save(schedule, 'Save meeting');
      const result = ok(await api(page, '/supervisor-meetings'));
      meeting = (Array.isArray(result) ? result : result.items).find(
        (row) => row.title === 'M3 literature conversation',
      );
      assert.ok(meeting);
      await go(page, 'supervisor-meetings/' + meeting.id);
      await page.getByRole('button', { name: 'Edit notes', exact: true }).first().click();
      const notes = page.getByRole('dialog', { name: 'Edit / reschedule meeting', exact: true });
      await notes
        .getByLabel('Decisions (optional)', { exact: true })
        .fill('Narrow the research question');
      await save(notes, 'Save meeting');
      meeting = ok(await api(page, '/supervisor-meetings/' + meeting.id));
      assert.equal(meeting.notes.decisions, 'Narrow the research question');
      assert.equal(meeting.goalIds[0], goal.id);
    },
  );
  await check(
    'research editors: preparation/follow-up action statuses, meeting completion and archives',
    async () => {
      await page.getByRole('button', { name: 'Add preparation task', exact: true }).click();
      const action = page.getByRole('dialog', { name: /preparation|action/i });
      await action.getByLabel('Action title', { exact: true }).fill('M3 prepare reading');
      await action.getByLabel(/^Task week/).selectOption(plan.id);
      await action.getByRole('checkbox', { name: new RegExp(task.title) }).check();
      await save(action, 'Save action');
      await page.getByRole('button', { name: 'Add follow-up task', exact: true }).click();
      const follow = page.getByRole('dialog', { name: /follow-up|action/i });
      await follow.getByLabel('Action title', { exact: true }).fill('M3 follow through');
      await follow.getByLabel(/^Manual action status/).selectOption('completed');
      await save(follow, 'Save action');
      const preparation = page
        .locator('pq-meeting-action')
        .filter({ has: page.getByRole('heading', { name: 'M3 prepare reading', exact: true }) });
      await preparation.getByRole('button', { name: 'Edit action', exact: true }).click();
      const edit = page.getByRole('dialog', { name: /Edit.*action/i });
      await edit.getByLabel(/^Manual action status/).selectOption('completed');
      await save(edit, 'Save action');
      await page.getByRole('button', { name: 'Mark completed', exact: true }).click();
      await page
        .getByRole('button', { name: 'Mark completed', exact: true })
        .waitFor({ state: 'hidden' });
      meeting = ok(await api(page, '/supervisor-meetings/' + meeting.id));
      assert.equal(meeting.status, 'completed');
      assert.ok(meeting.actions.every((row) => row.status === 'completed'));
      await page.getByRole('button', { name: 'Archive meeting', exact: true }).click();
      const confirmation = page.getByRole('dialog', { name: /Archive M3 literature conversation/ });
      await save(confirmation, 'Confirm');
      await page
        .getByRole('button', { name: 'Archive meeting', exact: true })
        .waitFor({ state: 'hidden' });
      assert.ok(ok(await api(page, '/supervisor-meetings/' + meeting.id)).archivedAt);
    },
  );
  await check(
    'research editors: weekly import uses authenticated signed planning and roadmap replacement clears checkpoint links',
    async () => {
      const input = JSON.parse(
        fs.readFileSync(
          path.join(__dirname, '../../public/help/examples/weekly-plan.v1.example.json'),
          'utf8',
        ),
      );
      await go(page, 'weekly-plan');
      await page.getByRole('button', { name: 'Import Weekly Plan', exact: true }).click();
      await page.locator('#plan-file').setInputFiles({
        name: 'synthetic-week.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(input)),
      });
      const imported = page.getByRole('dialog', { name: 'Import Weekly Plan', exact: true });
      await save(imported, 'Confirm import');
      assert.ok(ok(await api(page, '/weekly-plans')).some((row) => row.weekId === input.weekId));
      const roadmap = JSON.parse(
        fs.readFileSync(
          path.join(__dirname, '../../public/help/examples/roadmap.v1.example.json'),
          'utf8',
        ),
      );
      const before = ok(await api(page, '/gamification/summary')).totalXp;
      await go(page, 'roadmap');
      await page.getByRole('button', { name: 'Import roadmap', exact: true }).click();
      await page.getByLabel('Roadmap JSON file (maximum 500 KiB)').setInputFiles({
        name: 'synthetic-roadmap.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(roadmap)),
      });
      const replace = page.getByRole('dialog', { name: 'Import research roadmap', exact: true });
      await replace
        .getByLabel('Type REPLACE ROADMAP to confirm', { exact: true })
        .fill('REPLACE ROADMAP');
      await save(replace, 'Replace roadmap');
      const current = ok(await api(page, '/roadmap/0'));
      assert.equal(current.status, 'current');
      assert.ok(
        current.checkpoints.every((row) => !(row.goalIds ?? row.linkedGoalIds ?? []).length),
      );
      assert.notEqual(current.checkpoints[0].checkpointIdentity, cp.checkpointIdentity);
      assert.equal(ok(await api(page, '/gamification/summary')).totalXp, before);
      assert.ok(await findGoal());
    },
  );
  await check(
    'research editors: complete graph export/restore remaps edited entities and leaves user B intact',
    async () => {
      const file = ok(await api(page, '/backup/export'));
      assert.equal(file.schemaVersion, 1);
      assert.ok(file.data.supervisorMeetings.length);
      assert.ok(file.data.researchSkills.some((row) => row.id === skill.id));
      await go(page, 'settings');
      await page.getByLabel('Choose backup JSON').setInputFiles({
        name: 'complete-owned-graph.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
      });
      const restore = page.getByRole('dialog', { name: 'Restore saved progress', exact: true });
      await restore
        .getByLabel('Type REPLACE ALL DATA to confirm replacement')
        .fill('REPLACE ALL DATA');
      await restore.getByRole('button', { name: 'Replace data and restore', exact: true }).click();
      await page.waitForURL('**/app/dashboard');
      await page.locator('pq-shell main h1').waitFor();
      const restored = ok(await api(page, '/backup/export'));
      assert.notEqual(
        restored.data.supervisorMeetings.find((row) => row.title === meeting.title).id,
        meeting.id,
      );
      assert.notEqual(
        restored.data.researchSkills.find((row) => row.name === skill.name).id,
        skill.id,
      );
      assert.equal(restored.data.xpTransactions.length, file.data.xpTransactions.length);
      assert.equal(JSON.stringify(ok(await api(b, '/backup/export')).data), baselineBData);
    },
  );
  await check(
    'research editors: dark/light keyboard landmarks, control labels, focus and measured text contrast',
    async () => {
      const evidence = [];
      const labels = {
        dashboard: 'Dashboard',
        'weekly-plan': 'Weekly plan',
        goals: 'Goals',
        roadmap: 'Roadmap',
        skills: 'Research Skill Tree',
        'supervisor-meetings': 'Supervisor meetings',
        focus: 'Focus',
        achievements: 'Achievements',
      };
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const theme of ['dark', 'light']) {
          const current = await page.locator('html').getAttribute('data-theme');
          if (current !== theme)
            await page
              .getByRole('button', { name: 'Switch to ' + theme + ' theme', exact: true })
              .click();
          for (const route of Object.keys(labels)) {
            await go(page, route);
            await page.waitForLoadState('networkidle');
            assert.equal(await page.locator('main').count(), 1);
            assert.equal(await page.locator('main h1').count(), 1);
            assert.ok(
              await page.evaluate(
                () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 2,
              ),
              route + ' horizontal overflow',
            );
            await page.getByRole('button', { name: 'Open account menu', exact: true }).focus();
            await page.keyboard.press('Tab');
            await page.keyboard.press('Shift+Tab');
            assert.notEqual(
              await page
                .locator(':focus')
                .evaluate((element) => globalThis.getComputedStyle(element).outlineStyle),
              'none',
            );
            const measureContrast = (element) => {
              const parse = (value) => (value.match(/[\d.]+/g) ?? []).map(Number);
              let current = element,
                bg;
              while (current) {
                const candidate = parse(globalThis.getComputedStyle(current).backgroundColor);
                if (candidate.length === 3 || candidate[3] > 0) {
                  bg = candidate;
                  break;
                }
                current = current.parentElement;
              }
              const fg = parse(globalThis.getComputedStyle(element).color);
              bg ??= [255, 255, 255];
              const luminance = (rgb) =>
                rgb
                  .slice(0, 3)
                  .map((v) => v / 255)
                  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
                  .reduce((sum, v, index) => sum + v * [0.2126, 0.7152, 0.0722][index], 0);
              const a = luminance(fg),
                c = luminance(bg);
              return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
            };
            const contrast = await page.locator('main h1').evaluate(measureContrast);
            assert.ok(contrast >= 3, route + ' large heading contrast ' + contrast);
            const description = page.locator('main pq-page-header p.description');
            const normalContrast = (await description.count())
              ? await description.evaluate(measureContrast)
              : null;
            if (normalContrast !== null)
              assert.ok(
                normalContrast >= 4.5,
                route + ' normal description contrast ' + normalContrast,
              );
            evidence.push({
              width,
              theme,
              route,
              headingContrast: contrast,
              descriptionContrast: normalContrast,
            });
            await page.screenshot({
              path: path.join(
                screenshotDir,
                'editors-' + route + '-' + theme + '-' + width + '.png',
              ),
              fullPage: true,
            });
          }
        }
      }
      fs.writeFileSync(
        path.join(screenshotDir, '../contrast-evidence.json'),
        JSON.stringify(
          {
            scope: 'Page headings and page-header descriptions only; not a WCAG audit',
            measurements: evidence,
          },
          null,
          2,
        ) + '\n',
      );
    },
  );
};
