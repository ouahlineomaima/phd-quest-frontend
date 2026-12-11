// Normal synthetic login and real saves against the verified UX demo only.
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
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-05b/refinements');
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function main() {
  const cfg = configuration(),
    mongo = await new MongoClient(URI).connect();
  await ownedDatabase(mongo, cfg);
  await mongo.close();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {}),
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  const errors = [],
    checks = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  page.setDefaultTimeout(12000);
  fs.mkdirSync(output, { recursive: true });
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true, 'Synthetic API read');
    return response.json();
  };
  const snapshot = async () => {
    const file = await get('backup/export');
    return Object.fromEntries(
      [
        'weeklyPlans',
        'xpTransactions',
        'dailyActivity',
        'achievements',
        'focusSessions',
        'goals',
        'researchSkills',
        'supervisorMeetings',
      ].map((section) => [section, hash(file.data[section])]),
    );
  };
  const editor = page.locator('pq-roadmap-editor dialog[open]'),
    drawer = page.locator('dialog.chapter-drawer[open]');
  const submit = async (name) => {
    await editor.getByRole('button', { name, exact: true }).click();
    await editor.waitFor({ state: 'hidden' });
  };
  const persist = async (button) => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/roadmap/commands') &&
          response.request().method() === 'POST',
      ),
      button.click(),
    ]);
    assert.equal(response.ok(), true, 'Synthetic roadmap save');
    await response.finished();
  };
  const closeDrawer = async () => {
    await drawer.getByRole('button', { name: 'Close level drawer' }).click();
    await drawer.waitFor({ state: 'hidden' });
  };
  const open = async (level) => {
    await page
      .getByRole('button', {
        name: 'Open level ' + level.displayNumber + ': ' + level.title,
        exact: true,
      })
      .click();
    await drawer.waitFor();
  };
  const geometry = async (locator) => {
    const value = await locator.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        body = el.querySelector('.pq-modal-body'),
        footer = el.querySelector('.pq-modal-footer').getBoundingClientRect();
      return {
        fits:
          r.left >= -1 &&
          r.right <= globalThis.innerWidth + 1 &&
          r.top >= 0 &&
          r.bottom <= globalThis.innerHeight + 1,
        body: body.scrollWidth <= body.clientWidth + 1,
        footer: footer.bottom <= globalThis.innerHeight + 1,
      };
    });
    assert.deepEqual(value, { fits: true, body: true, footer: true });
  };
  try {
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = await snapshot();
    await page.goto(origin + '/app/roadmap');
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
    const name = 'UX verification ' + randomUUID().slice(0, 8);
    await page.getByRole('button', { name: 'Add year', exact: true }).click();
    await editor.getByRole('textbox').first().fill(name);
    await submit('Add research year');
    let state = await get('roadmap/structure');
    const year = state.years.find((year) => year.title === name);
    assert.ok(year);
    await page.reload();
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
    const yearCard = page.locator('.year-card[data-year-id="' + year.id + '"]');
    await yearCard.getByRole('button', { name: 'Add level', exact: true }).click();
    await editor.getByRole('textbox').first().fill('Synthetic appended level');
    state = await get('roadmap/structure');
    const csrf = await get('auth/csrf');
    const concurrent = await context.request.post(origin + '/api/roadmap/commands', {
      data: {
        revision: state.revision,
        command: { type: 'rename-year', yearId: year.id, title: name },
      },
      headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
    });
    assert.equal(concurrent.ok(), true);
    await editor.getByRole('button', { name: 'Add level', exact: true }).click();
    await editor.getByRole('button', { name: 'Refresh and review', exact: true }).waitFor();
    assert.equal(
      await editor.getByRole('textbox').first().inputValue(),
      'Synthetic appended level',
    );
    await editor.getByRole('button', { name: 'Refresh and review', exact: true }).click();
    checks.push('stale structural edits retain drafts and require explicit refresh/review');
    await submit('Add level');
    state = await get('roadmap/structure');
    let level = state.levels.find((level) => level.yearId === year.id);
    assert.ok(level && level.status === 'locked');
    await open(level);
    await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
    await drawer.getByRole('button', { name: 'Add checkpoint', exact: true }).click();
    await editor.getByRole('textbox').first().fill('Synthetic outcome');
    await editor.getByRole('textbox').nth(1).fill('A compact, test-only checkpoint description.');
    const required = editor.getByRole('switch', { name: 'Required checkpoint', exact: true });
    await required.press('Space');
    await editor.getByRole('switch', { name: 'Required checkpoint', checked: false }).waitFor();
    await required.press('Space');
    await editor.getByRole('switch', { name: 'Required checkpoint', checked: true }).waitFor();
    await submit('Add checkpoint');
    state = await get('roadmap/structure');
    level = state.levels.find((row) => row.id === level.id);
    let cp = level.checkpoints[0];
    assert.ok(cp.mandatory);
    await closeDrawer();
    await page.reload();
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
    await open(level);
    await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
    let card = drawer.locator('details.checkpoint-card').filter({ hasText: 'Synthetic outcome' });
    await card.locator('summary').first().click();
    await card.locator('..').getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
    await editor.getByRole('textbox').first().fill('Synthetic outcome edited');
    await submit('Save changes');
    assert.equal(
      (await get('roadmap/structure')).levels.find((row) => row.id === level.id).checkpoints[0]
        .title,
      'Synthetic outcome edited',
    );
    checks.push('year/level creation and checkpoint create/edit persist after reload');
    card = drawer
      .locator('details.checkpoint-card')
      .filter({ hasText: 'Synthetic outcome edited' });
    if ((await card.getAttribute('open')) === null) await card.locator('summary').first().click();
    await card
      .locator('..')
      .getByRole('button', { name: 'Delete checkpoint', exact: true })
      .click();
    await editor
      .getByText('The last required checkpoint cannot be deleted.', { exact: true })
      .waitFor();
    assert.equal(await editor.getByRole('button', { name: 'Confirm deletion' }).isDisabled(), true);
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    checks.push('last required checkpoint deletion exposes a blocker');
    const manage = card.locator('details.manage-goals');
    await manage.locator('summary').click();
    const checkbox = manage.getByRole('checkbox').first();
    await checkbox.check();
    const toolbar = manage.locator('.goal-link-toolbar');
    assert.equal(await manage.getByRole('button', { name: 'Save links', exact: true }).count(), 1);
    await toolbar.getByText('Unsaved changes', { exact: true }).waitFor();
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await manage.locator('summary').click();
    assert.notEqual(await manage.getAttribute('open'), null);
    page.on('dialog', (dialog) => dialog.accept());
    await toolbar.getByRole('button', { name: 'Cancel', exact: true }).click();
    await manage.getByRole('checkbox', { checked: false }).first().waitFor();
    assert.equal(await checkbox.isChecked(), false);
    await checkbox.check();
    let failed = false;
    const failure = async (route) => {
      failed = true;
      await route.fulfill({ status: 500, json: { message: 'Synthetic association save failure' } });
    };
    await context.route('**/api/roadmap/commands', failure);
    const [failureResponse] = await Promise.all([
      page.waitForResponse(
        (response) => response.url().endsWith('/api/roadmap/commands') && response.status() === 500,
      ),
      toolbar.getByRole('button', { name: 'Save links', exact: true }).click(),
    ]);
    await failureResponse.finished();
    await context.unroute('**/api/roadmap/commands', failure);
    assert.equal(failed, true);
    await toolbar.getByText('Unsaved changes', { exact: true }).waitFor();
    assert.equal(await checkbox.isChecked(), true);
    checks.push(
      'top save/cancel controls are unique, cancel restores selections, failures and dismissal retain drafts',
    );
    await persist(manage.getByRole('button', { name: 'Save links', exact: true }));
    state = await get('roadmap/structure');
    cp = state.levels.find((row) => row.id === level.id).checkpoints[0];
    assert.equal(cp.goalIds.length, 1);
    assert.notEqual(cp.progress.percentage, null);
    await toolbar.locator('button:disabled').filter({ hasText: 'Save links' }).waitFor();
    const reloaded = (await get('roadmap/structure')).levels.find((row) => row.id === level.id)
      .checkpoints[0];
    assert.deepEqual(reloaded.goalIds, cp.goalIds);
    assert.equal(reloaded.progress.percentage, cp.progress.percentage);
    assert.equal(await drawer.locator('pq-notification').count(), 0);
    assert.equal(cp.completed, false);
    assert.equal(state.levels.find((row) => row.id === level.id).status, 'locked');
    await checkbox.uncheck();
    await persist(manage.getByRole('button', { name: 'Save links', exact: true }));
    while (await page.getByRole('button', { name: 'Dismiss notification', exact: true }).count())
      await page.getByRole('button', { name: 'Dismiss notification', exact: true }).first().click();
    checks.push('future goal linking saves without validation or unlocking');
    await closeDrawer();
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await page.setViewportSize({ width, height });
        const toggle = page.getByRole('switch', { name: 'Dark theme', exact: true });
        if (((await toggle.getAttribute('aria-checked')) === 'true') !== dark) await toggle.click();
        assert.equal(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
          true,
        );
        await page.locator('.roadmap-heading').scrollIntoViewIfNeeded();
        await page.screenshot({
          path: path.join(output, 'management-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await open(level);
        await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
        await geometry(drawer);
        const shell = drawer.locator('.checkpoint-shell').first();
        const edit = shell.getByRole('button', { name: 'Edit checkpoint', exact: true });
        const summary = shell.locator('.checkpoint-card > summary');
        const editBox = await edit.boundingBox(),
          summaryBox = await summary.boundingBox();
        assert.ok(
          editBox.x >= summaryBox.x &&
            editBox.y >= summaryBox.y &&
            editBox.y + editBox.height <= summaryBox.y + summaryBox.height,
        );
        assert.equal(await edit.innerText(), '');
        await page.screenshot({
          path: path.join(
            output,
            'checkpoints-' + width + '-' + (dark ? 'dark' : 'light') + '.png',
          ),
        });
        await summary.click();
        const links = shell.locator('details.manage-goals');
        await links.locator('summary').click();
        await links.getByRole('checkbox').first().check();
        const actions = links.locator('.goal-link-toolbar');
        await actions.getByText('Unsaved changes', { exact: true }).waitFor();
        await links.getByRole('checkbox').last().scrollIntoViewIfNeeded();
        const actionBox = await actions.boundingBox(),
          bodyBox = await drawer.locator('.pq-modal-body').boundingBox();
        assert.ok(
          actionBox.y >= bodyBox.y - 1 &&
            actionBox.y + actionBox.height <= bodyBox.y + bodyBox.height + 1,
          'Contextual actions remain visible above a long goal list',
        );
        await page.screenshot({
          path: path.join(output, 'goal-links-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await actions.getByRole('button', { name: 'Cancel', exact: true }).click();
        await actions.locator('button:disabled').filter({ hasText: 'Save links' }).waitFor();
        await closeDrawer();
      }
    checks.push('desktop, small laptop and mobile drawers/layouts in both themes');
    await page.setViewportSize({ width: 1280, height: 600 });
    const scaling = await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await open(level);
    await geometry(drawer);
    await closeDrawer();
    await scaling.evaluate((element) => element.remove());
    checks.push('drawer fits at 200% text scaling');
    await page.setViewportSize({ width: 1440, height: 900 });
    const title = yearCard.locator('pq-inline-title .title-text');
    await title.dblclick();
    await yearCard.locator('pq-inline-title input').fill(name + ' renamed');
    await yearCard.getByRole('button', { name: 'Save', exact: true }).click();
    await yearCard.locator('pq-inline-title input').waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('tooltip').count(), 0);
    checks.push('inline year edit saves without a tooltip');
    await yearCard.getByRole('button', { name: /^Delete level \d+:/ }).click();
    await editor.getByRole('textbox').fill('DELETE');
    await submit('Confirm deletion');
    await yearCard.getByRole('button', { name: 'Delete empty year', exact: true }).click();
    await editor.getByRole('textbox').fill('DELETE');
    await submit('Confirm deletion');
    assert.equal(
      (await get('roadmap/structure')).years.some((row) => row.id === year.id),
      false,
    );
    checks.push('signed deletion of test-only future level and empty year');
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(errors, []);
    checks.push('all original synthetic research/history and rewards unchanged; no browser errors');
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify({ checks, screenshots: 18 }, null, 2),
    );
    console.log(JSON.stringify({ pass: checks.length, checks, screenshots: output }));
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') });
    console.error('Browser URL path: ' + new URL(page.url()).pathname);
    console.error('Browser exception count: ' + errors.length);
    throw error;
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    try {
      const response = await context.request.get(origin + '/api/auth/csrf');
      const csrf = await response.json();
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
  console.error(
    String(error.stack)
      .split('\n')
      .find((line) => line.includes('flexible-roadmap.browser.cjs')) ?? '',
  );
  process.exitCode = 1;
});
