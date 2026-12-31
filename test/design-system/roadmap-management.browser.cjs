// Existing isolated acceptance runtime only; real synthetic saves, no production URLs.
/* global document, innerWidth */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
async function main() {
  const pointer = JSON.parse(
    fs.readFileSync(
      path.join(backend, '.artifacts/feature-6-notifications/current-acceptance.private.json'),
    ),
  );
  const env = JSON.parse(fs.readFileSync(path.join(pointer.directory, 'environment.private.json')));
  assert.equal(pointer.origin, 'http://127.0.0.1:4312');
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.match(env.AUTH_MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1/);
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const origin = pointer.origin,
    output = path.join(backend, '.artifacts/feature-9-1');
  fs.mkdirSync(output, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  const result = { checks: [], errors: [] },
    tag = process.env.PHDQ_F9_RESUME_TAG || randomUUID().slice(0, 8);
  let requests = 0;
  const record = (name) => {
    result.checks.push(name);
    console.log('PASS: ' + name);
  };
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) return route.abort();
    assert.ok(++requests < 350, 'bounded browser requests');
    return route.continue();
  });
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill('feature6-owner@example.test');
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    const csrf = await (await context.request.get(origin + '/api/auth/csrf')).json();
    const get = async (p) => {
      const r = await context.request.get(origin + '/api/' + p);
      assert.equal(r.status(), 200);
      return r.json();
    };
    const post = async (p, body) => {
      const r = await context.request.post(origin + '/api/' + p, {
        data: body,
        headers: {
          Origin: origin,
          'X-PhDQ-Auth': '1',
          'X-CSRF-Token': csrf.csrfToken ?? csrf.token,
        },
      });
      assert.ok([200, 201].includes(r.status()), await r.text());
      return r.json();
    };
    const cmd = async (command) =>
      post('roadmap/commands', { revision: (await get('roadmap/structure')).revision, command });
    let state = await get('roadmap/structure');
    if (!state.levels.length) await cmd({ type: 'setup' });
    let year, destination, level, group, card;
    if (!process.env.PHDQ_F9_RESUME_TAG) {
      await page.goto(origin + '/app/roadmap');
      await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
      await page.waitForURL('**/app/roadmap/manage');
      assert.equal(await page.locator('.roadmap-map').count(), 0);
      record('management is a separate guarded route');
      await page.getByRole('button', { name: 'Add year', exact: true }).click();
      const editor = page.locator('pq-roadmap-editor');
      await editor.getByLabel('Year title', { exact: true }).fill('F9 ' + tag + ' Exploration');
      await editor.getByRole('radio', { name: 'Observatory', exact: true }).check();
      await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await page.screenshot({ path: path.join(output, 'island-picker-desktop-dark.png') });
      await editor.getByRole('button', { name: 'Add research year', exact: true }).click();
      await editor.waitFor({ state: 'detached' });
      state = await get('roadmap/structure');
      year = state.years.find((y) => y.title === 'F9 ' + tag + ' Exploration');
      assert.equal(year.islandStyle, 'observatory');
      await cmd({ type: 'add-year', title: 'F9 ' + tag + ' Extension', islandStyle: 'fortress' });
      state = await get('roadmap/structure');
      destination = state.years.at(-1);
      await page.reload();
      group = page
        .locator('.management-year')
        .filter({ has: page.getByText(year.title, { exact: true }) });
      await group.getByRole('button', { name: 'Add level', exact: true }).click();
      await editor.getByLabel('Level title', { exact: true }).fill('F9 ' + tag + ' First');
      await editor
        .getByLabel('Description', { exact: true })
        .fill('Synthetic management acceptance');
      await editor.getByRole('button', { name: 'Add level', exact: true }).click();
      await editor.waitFor({ state: 'detached' });
      state = await get('roadmap/structure');
      level = state.levels.find((l) => l.title === 'F9 ' + tag + ' First');
      await cmd({
        type: 'add-level',
        yearId: year.id,
        title: 'F9 ' + tag + ' Second',
        description: 'Second synthetic level',
      });
      await cmd({
        type: 'add-checkpoint',
        levelId: level.id,
        title: 'F9 ' + tag + ' Evidence',
        description: 'Synthetic checkpoint',
        mandatory: true,
      });
      await page.reload();
      card = page
        .locator('.management-level')
        .filter({ has: page.locator('summary strong').filter({ hasText: level.title }) });
      await card.locator(':scope > summary').click();
      await card.getByRole('button', { name: 'Edit level', exact: true }).click();
      await card.getByLabel('Level title', { exact: true }).fill(level.title + ' edited');
      await card.getByRole('button', { name: 'Add outcome', exact: true }).click();
      await card.getByLabel('Outcome 1', { exact: true }).fill('Synthetic outcome');
      page.once('dialog', (d) => d.dismiss());
      await page.getByRole('link', { name: 'Back to roadmap', exact: true }).click();
      assert.ok(page.url().endsWith('/manage'));
      assert.equal(
        await card.getByLabel('Outcome 1', { exact: true }).inputValue(),
        'Synthetic outcome',
      );
      record('navigation cancellation preserves the independent level draft');
      await card.getByRole('button', { name: 'Save changes', exact: true }).click();
      await card.getByRole('button', { name: 'Edit level', exact: true }).waitFor();
      state = await get('roadmap/structure');
      level = state.levels.find((l) => l.id === level.id);
      assert.deepEqual(level.objectives, ['Synthetic outcome']);
      await card.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      await card.getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
      await card
        .getByLabel('Checkpoint title', { exact: true })
        .fill('F9 ' + tag + ' Evidence edited');
      await card.getByRole('button', { name: 'Save changes', exact: true }).click();
      await page.waitForFunction(
        () => !document.querySelector('.inline-level-editor button[type=submit]'),
      );
      record('inline Overview/outcome and checkpoint editors persist without a global draft');
    } else {
      state = await get('roadmap/structure');
      year = state.years.find((y) => y.title === 'F9 ' + tag + ' Exploration');
      destination = state.years.find((y) => y.title === 'F9 ' + tag + ' Extension');
      level = state.levels.find((l) => l.title === 'F9 ' + tag + ' First edited');
      await page.goto(origin + '/app/roadmap/manage');
      group = page
        .locator('.management-year')
        .filter({ has: page.getByText(year.title, { exact: true }) });
      card = page
        .locator('.management-level')
        .filter({ has: page.locator('summary strong').filter({ hasText: level.title }) });
      record('reuse accepted initial browser evidence');
    }
    if (!process.env.PHDQ_F9_RESUME_TAG) {
      await card.locator(':scope > summary').click();
      const reorder = page.waitForResponse(
        (r) => r.url().endsWith('/roadmap/commands') && r.request().method() === 'POST',
      );
      await group
        .getByRole('button', { name: 'Move F9 ' + tag + ' Second up', exact: true })
        .click();
      assert.equal((await reorder).status(), 201);
    }
    await page.reload();
    state = await get('roadmap/structure');
    assert.equal(
      state.levels.filter((l) => l.yearId === year.id)[0].title,
      'F9 ' + tag + ' Second',
    );
    card = page
      .locator('.management-level')
      .filter({ has: page.locator('summary strong').filter({ hasText: level.title }) });
    if (!process.env.PHDQ_F9_FINISH_ONLY) {
      await card.locator(':scope > summary').click();
      const moving = page.waitForResponse(
        (r) => r.url().endsWith('/roadmap/commands') && r.request().method() === 'POST',
      );
      await card.getByLabel('Move to year', { exact: true }).selectOption(destination.id);
      assert.equal((await moving).status(), 201);
      await page.waitForFunction(() => !document.querySelector('.inline-level-editor'));
      state = await get('roadmap/structure');
      assert.equal(state.levels.find((l) => l.id === level.id).yearId, destination.id);
      record('accessible reordering and cross-year movement preserve level identity');
      const goalPreview = await post('weekly-plans/planning/preview', {
        requestId: randomUUID(),
        kind: 'create-goal',
        goal: { title: 'F9 ' + tag + ' Linked goal', scope: 'research' },
      });
      await post('weekly-plans/planning/confirm', {
        command: goalPreview.command,
        revision: goalPreview.revision,
        digest: goalPreview.digest,
      });
      await page.goto(origin + '/app/goals');
      const goalCard = page
        .locator('pq-goal-card')
        .filter({ hasText: 'F9 ' + tag + ' Linked goal' });
      await goalCard.getByRole('button', { name: /actions/i }).click();
      await page.getByRole('menuitem', { name: /edit/i }).click();
      const form = page.locator('pq-planning-editor dialog[open]');
      await form.locator('summary').filter({ hasText: 'Linked checkpoints' }).click();
      await form
        .getByRole('searchbox', { name: 'Search checkpoints', exact: true })
        .fill('F9 ' + tag + ' Evidence edited');
      await form.locator('pq-checkpoint-picker input[type=checkbox]').check();
      await form.getByRole('button', { name: 'Save changes', exact: true }).click();
      await form.locator('pq-goal-fields').waitFor({ state: 'detached' });
    }
    state = await get('roadmap/structure');
    const linked = state.levels.find((l) => l.id === level.id).checkpoints[0];
    assert.equal(linked.goalIds.length, 1);
    record('goal-side checkpoint selection persists through guarded save');
    await page.goto(origin + '/app/roadmap/manage');
    await page.getByRole('button', { name: 'Export template', exact: true }).waitFor();
    const downloadWait = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export template', exact: true }).click();
    const download = await downloadWait;
    const stream = await download.createReadStream(),
      chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const template = JSON.parse(Buffer.concat(chunks));
    assert.equal(template.schemaVersion, 2);
    assert.equal(template.years.find((y) => y.title === year.title).islandStyle, 'observatory');
    record('template export retains effective year styles');
    if (!process.env.PHDQ_F9_LAYOUT_ONLY) {
      card = page
        .locator('.management-level')
        .filter({ has: page.locator('summary strong').filter({ hasText: level.title }) });
      await card.locator(':scope > summary').click();
      await card.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      await card.locator('[data-checkpoint-id] > summary').click();
      const links = card.locator('details.manage-goals');
      await links.locator(':scope > summary').click();
      const linkedGoal = links.locator('input[data-goal-id="' + linked.goalIds[0] + '"]');
      assert.equal(await linkedGoal.isChecked(), true);
      await linkedGoal.uncheck();
      const unlinking = page.waitForResponse(
        (r) => r.url().endsWith('/roadmap/commands') && r.request().method() === 'POST',
      );
      await links.getByRole('button', { name: 'Save links', exact: true }).click();
      assert.equal((await unlinking).status(), 201);
      assert.deepEqual(
        (await get('roadmap/structure')).levels.find((l) => l.id === level.id).checkpoints[0]
          .goalIds,
        [],
      );
      await page.goto(origin + '/app/goals');
      const reloadedGoal = page
        .locator('pq-goal-card')
        .filter({ hasText: 'F9 ' + tag + ' Linked goal' });
      await reloadedGoal.getByRole('button', { name: 'Goal actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Edit goal', exact: true }).click();
      const goalEditor = page.locator('pq-planning-editor dialog[open]');
      await goalEditor.locator('summary').filter({ hasText: 'Linked checkpoints' }).click();
      await goalEditor
        .getByRole('searchbox', { name: 'Search checkpoints', exact: true })
        .fill('F9 ' + tag + ' Evidence edited');
      const checkpointChoice = goalEditor.locator('pq-checkpoint-picker input[type=checkbox]');
      assert.equal(await checkpointChoice.isChecked(), false);
      await checkpointChoice.check();
      await goalEditor.getByRole('button', { name: 'Save changes', exact: true }).click();
      await goalEditor.locator('pq-goal-fields').waitFor({ state: 'detached' });
      record('checkpoint-side unlink and goal-side reload/relink stay synchronized');
      await page.goto(origin + '/app/roadmap/manage');
      await page.setViewportSize({ width: 390, height: 900 });
      await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
      await page.getByRole('button', { name: 'Edit ' + year.title, exact: true }).click();
      const yearEditor = page.locator('pq-roadmap-editor');
      assert.equal(await yearEditor.getByRole('radio').count(), 4);
      await yearEditor.getByRole('radio', { name: 'Observatory', exact: true }).focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(
        await yearEditor.getByRole('radio', { name: 'Temple', exact: true }).isChecked(),
        true,
      );
      await page.screenshot({ path: path.join(output, 'island-picker-mobile-light.png') });
      page.once('dialog', (d) => d.accept());
      await yearEditor.getByRole('button', { name: 'Cancel', exact: true }).click();
      await yearEditor.waitFor({ state: 'detached' });
      assert.equal(
        (await get('roadmap/structure')).years.find((y) => y.id === year.id).islandStyle,
        'observatory',
      );
      record('2×2 style picker supports mobile keyboard selection and cancel');
    }
    card = page
      .locator('.management-level')
      .filter({ has: page.locator('summary strong').filter({ hasText: level.title }) });
    await card.locator(':scope > summary').focus();
    await page.keyboard.press('Enter');
    await card.getByRole('button', { name: 'Edit level', exact: true }).waitFor();
    assert.equal(
      await card.getByLabel('Move to year', { exact: true }).inputValue(),
      destination.id,
    );
    await card.getByRole('button', { name: 'Delete ' + level.title, exact: true }).click();
    await page
      .locator('pq-roadmap-editor')
      .getByRole('button', { name: 'Cancel', exact: true })
      .click();
    await page.locator('pq-roadmap-editor').waitFor({ state: 'detached' });
    assert.equal(await card.getAttribute('open'), '');
    record('keyboard expansion and management icon actions preserve disclosure state');
    await card.getByRole('button', { name: 'Edit level', exact: true }).click();
    const descriptionField = card.getByLabel('Description', { exact: true });
    const savedDescription = await descriptionField.inputValue();
    await descriptionField.fill(savedDescription + ' unsaved');
    page.once('dialog', (d) => d.dismiss());
    await card.getByLabel('Move to year', { exact: true }).selectOption(year.id);
    assert.equal(
      await card.getByLabel('Move to year', { exact: true }).inputValue(),
      destination.id,
    );
    assert.equal(await descriptionField.inputValue(), savedDescription + ' unsaved');
    await descriptionField.fill(savedDescription);
    record('cancelled cross-year move restores its selected year and retains the draft');
    for (const [width, theme] of [
      [1440, 'dark'],
      [1440, 'light'],
      [390, 'dark'],
      [390, 'light'],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await card.locator('.inline-level-editor').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(output, `management-${width}-${theme}.png`) });
    }
    record('desktop/mobile in both themes fit without horizontal overflow');
    await card.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    await page.getByRole('link', { name: 'Back to roadmap', exact: true }).click();
    await page.waitForURL('**/app/roadmap');
    await page
      .getByRole('button', {
        name:
          'Level ' +
          (await get('roadmap/structure')).levels.find((l) => l.id === level.id).displayNumber +
          ': ' +
          level.title,
        exact: true,
      })
      .click();
    const drawer = page.locator('dialog.chapter-drawer[open]');
    assert.equal(await drawer.getByRole('button', { name: 'Edit level', exact: true }).count(), 0);
    await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
    await drawer.locator('[data-checkpoint-id] > summary').click();
    await drawer.locator('.manage-goals > summary').waitFor();
    record(
      'progression retains level details and checkpoint goal linking without structural controls',
    );
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
    result.requestCount = requests;
  } catch (error) {
    result.status = 'FAIL';
    result.error = error.message;
    await page.screenshot({ path: path.join(output, 'browser-failure.png') }).catch(() => {});
    fs.writeFileSync(
      path.join(output, 'browser-failure.html'),
      await page.content().catch(() => ''),
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(output, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
