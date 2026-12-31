// Focused acceptance corrections against the existing synthetic runtime only.
/* global document, innerWidth */
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
async function main({ origin, email, env, dialogOnly = false }) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.match(env.AUTH_MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1/);
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-9-1/corrections');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1366, height: 900 } }),
    page = await context.newPage();
  page.setDefaultTimeout(12000);
  const result = { checks: [], errors: [], completionRequests: [] };
  let requests = 0;
  const record = (name) => {
    result.checks.push(name);
    console.log('PASS: ' + name);
  };
  await context.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    assert.ok(++requests < 330);
    return route.continue();
  });
  page.on('pageerror', (e) => result.errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().endsWith('/roadmap/commands') && r.method() === 'POST') {
      const type = r.postDataJSON()?.command?.type;
      if (['complete-level', 'revalidate-level'].includes(type))
        result.completionRequests.push(type);
    }
  });
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    const csrf = await (await context.request.get(origin + '/api/auth/csrf')).json();
    const get = async (p) => {
      const r = await context.request.get(origin + '/api/' + p);
      assert.equal(r.status(), 200);
      return r.json();
    };
    const post = async (p, data) => {
      const r = await context.request.post(origin + '/api/' + p, {
        data,
        headers: {
          Origin: origin,
          'X-PhDQ-Auth': '1',
          'X-CSRF-Token': csrf.csrfToken ?? csrf.token,
        },
      });
      assert.ok([200, 201].includes(r.status()), await r.text());
      return r.json();
    };
    const view = () => get('roadmap/structure'),
      cmd = async (command) => {
        await page.waitForLoadState('networkidle');
        return post('roadmap/commands', { revision: (await view()).revision, command });
      };
    let state = await view();
    if (dialogOnly) {
      const camp = state.levels[0];
      await page.goto(origin + '/app/roadmap');
      await page.getByRole('button', { name: 'Level 0: ' + camp.title, exact: true }).click();
      const modal = page.locator('.level-confirmation[open]');
      const checkTop = async () => {
        await modal.waitFor();
        assert.equal(
          await modal.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          }),
          true,
        );
      };
      await page
        .locator('.chapter-drawer[open]')
        .getByRole('button', { name: 'Complete Preparation Camp', exact: true })
        .click();
      for (const [width, theme] of [
        [1366, 'dark'],
        [390, 'light'],
        [1366, 'light'],
        [390, 'dark'],
      ]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await checkTop();
        await page.screenshot({ path: path.join(out, `completion-${width}-${theme}.png`) });
      }
      await modal.getByRole('button', { name: 'Cancel', exact: true }).focus();
      await page.keyboard.press('Enter');
      await modal.waitFor({ state: 'hidden' });
      assert.equal(
        await page.locator('.chapter-drawer[open]').evaluate((el) => el.matches(':modal')),
        true,
      );
      await page
        .locator('.chapter-drawer[open]')
        .getByRole('button', { name: 'Close level drawer', exact: true })
        .click();
      await page.getByRole('button', { name: 'Manage roadmap', exact: true }).focus();
      await page.keyboard.press('Enter');
      await page.locator('.management-level > summary').first().click();
      await page
        .locator('.inline-level-editor')
        .getByRole('button', { name: 'Complete Preparation Camp', exact: true })
        .click();
      await checkTop();
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      assert.equal(result.completionRequests.length, 0);
      assert.equal((await view()).levels[0].status, 'current');
      assert.deepEqual(result.errors, []);
      record(
        'confirmation stays topmost across desktop/mobile theme changes, both entry points cancel without mutation',
      );
      result.status = 'PASS';
      result.requestCount = requests;
      return;
    }
    assert.equal(state.levels.length, 1, 'Owned fixture contains only Preparation Camp');
    const camp = (await view()).levels[0];
    const tag = randomUUID().slice(0, 8);
    const year = (await view()).years[0];
    await page.goto(origin + '/app/roadmap/manage');
    await page.getByRole('button', { name: 'Add level', exact: true }).click();
    const editor = page.locator('pq-roadmap-editor');
    await editor.getByLabel('Level title', { exact: true }).fill('Corrections ' + tag + ' first');
    await editor.getByRole('button', { name: 'Add level', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    state = await view();
    const first = state.levels[1];
    assert.equal(first.description, '');
    await cmd({
      type: 'add-checkpoint',
      levelId: first.id,
      title: 'Required evidence',
      mandatory: true,
    });
    await cmd({ type: 'add-level', yearId: year.id, title: 'Corrections ' + tag + ' empty' });
    const empty = (await view()).levels[2];
    await page.reload();
    const card = (level) =>
      page
        .locator('.management-level')
        .filter({ has: page.locator(':scope > summary strong').filter({ hasText: level.title }) });
    const panel = () => page.locator('.inline-level-editor');
    const tabs = async (scope) => {
      await scope.getByRole('tab', { name: 'Overview', exact: true }).click();
      await scope.locator('#chapter-panel-overview').waitFor({ state: 'visible' });
      assert.equal(await scope.locator('#chapter-panel-overview').isVisible(), true);
      assert.equal(await scope.locator('#chapter-panel-checkpoints').isVisible(), false);
      assert.equal(
        await scope
          .getByRole('heading', { name: 'Validated checkpoints', exact: true })
          .isVisible(),
        false,
      );
      await scope.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      await scope.locator('#chapter-panel-checkpoints').waitFor({ state: 'visible' });
      assert.equal(await scope.locator('#chapter-panel-overview').isVisible(), false);
      assert.equal(await scope.locator('#chapter-panel-checkpoints').isVisible(), true);
      assert.equal(
        await scope.getByRole('heading', { name: 'Expected outcomes', exact: true }).isVisible(),
        false,
      );
      assert.equal(
        await scope
          .getByRole('heading', { name: 'Validated checkpoints', exact: true })
          .isVisible(),
        true,
      );
    };
    await card(first).locator(':scope > summary').click();
    await tabs(panel());
    await panel().getByRole('tab', { name: 'Overview', exact: true }).click();
    await panel().getByRole('button', { name: 'Edit level', exact: true }).click();
    assert.equal(
      await panel().getByLabel('Description', { exact: true }).getAttribute('required'),
      null,
    );
    await panel().getByRole('button', { name: 'Save changes', exact: true }).click();
    await panel().getByRole('button', { name: 'Edit level', exact: true }).waitFor();
    assert.equal((await view()).levels.find((l) => l.id === first.id).description, '');
    await card(empty).locator(':scope > summary').click();
    await tabs(panel());
    assert.match(
      await panel().locator('#chapter-panel-checkpoints').innerText(),
      /No checkpoints yet/,
    );
    record('management tabs separate populated/empty levels; blank descriptions create and save');
    for (const [width, theme] of [
      [1366, 'dark'],
      [390, 'light'],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await tabs(panel());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.getByRole('link', { name: 'Back to roadmap', exact: true }).click();
    const drawer = page.locator('.chapter-drawer[open]');
    for (const level of [first, empty]) {
      const current = (await view()).levels.find((l) => l.id === level.id);
      await page
        .getByRole('button', {
          name: 'Level ' + current.displayNumber + ': ' + level.title,
          exact: true,
        })
        .click();
      await tabs(drawer);
      await drawer.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    }
    record('progression tabs separate populated/empty levels in both shared entry points');
    for (const cp of camp.checkpoints.filter((c) => c.mandatory && !c.completed))
      await cmd({
        type: 'validate-checkpoint',
        levelId: camp.id,
        checkpointIdentity: cp.checkpointIdentity,
        completed: true,
        evidence: '',
      });
    await page.reload();
    await page.getByRole('button', { name: 'Level 0: ' + camp.title, exact: true }).click();
    const modal = page.locator('.level-confirmation[open]');
    const openCancel = async (label) => {
      const count = result.completionRequests.length;
      await (page.url().endsWith('/manage') ? panel() : drawer)
        .getByRole('button', { name: label, exact: true })
        .click();
      await modal.getByRole('heading', { name: label, exact: true }).waitFor();
      if (label === 'Complete Preparation Camp') {
        await page.screenshot({ path: path.join(out, 'completion-desktop-dark.png') });
        await page.setViewportSize({ width: 390, height: 900 });
        await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        );
        await page.screenshot({ path: path.join(out, 'completion-mobile-light.png') });
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      }
      assert.equal(result.completionRequests.length, count);
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      assert.equal(result.completionRequests.length, count);
    };
    await openCancel('Complete Preparation Camp');
    assert.equal((await view()).levels[0].status, 'current');
    const confirm = async (label) => {
      const scope = page.url().endsWith('/manage') ? panel() : drawer;
      await scope.getByRole('button', { name: label, exact: true }).click();
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/roadmap/commands') && r.request().method() === 'POST',
      );
      await modal.getByRole('button', { name: label, exact: true }).evaluate((b) => {
        b.click();
        b.click();
      });
      assert.equal((await response).status(), 201);
      await modal.waitFor({ state: 'hidden' });
    };
    await confirm('Complete Preparation Camp');
    state = await view();
    assert.equal(state.levels.find((l) => l.status === 'current').id, first.id);
    assert.equal(result.completionRequests.length, 1);
    record(
      'Camp modal opening/cancellation do not mutate; explicit double activation sends once and unlocks Level 1',
    );
    await drawer.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    await page.getByRole('button', { name: 'Level 1: ' + first.title, exact: true }).click();
    await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
    await drawer.locator('[data-checkpoint-id] > summary').click();
    const validating = page.waitForResponse((r) => r.url().endsWith('/roadmap/commands'));
    await drawer.getByRole('button', { name: 'Validate checkpoint', exact: true }).click();
    assert.equal((await validating).status(), 201);
    await openCancel('Complete level 1');
    const beforeCompletion = (await view()).levels.find((l) => l.id === first.id);
    assert.equal(beforeCompletion.status, 'current');
    await confirm('Complete level 1');
    state = await view();
    const completedAt = state.levels.find((l) => l.id === first.id).completedAt;
    assert.equal(state.levels.find((l) => l.status === 'current').id, empty.id);
    assert.equal(result.completionRequests.length, 2);
    record('regular level uses compact confirmation and progresses once without a checkbox');
    await cmd({
      type: 'add-checkpoint',
      levelId: first.id,
      title: 'Revalidation evidence',
      mandatory: true,
    });
    state = await view();
    const extra = state.levels.find((l) => l.id === first.id).checkpoints.at(-1);
    await cmd({
      type: 'validate-checkpoint',
      levelId: first.id,
      checkpointIdentity: extra.checkpointIdentity,
      completed: true,
      evidence: '',
    });
    await drawer.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).focus();
    await page.keyboard.press('Enter');
    await card(first).locator(':scope > summary').click();
    await openCancel('Revalidate level');
    assert.equal((await view()).levels.find((l) => l.id === first.id).needsRevalidation, true);
    await panel().getByRole('button', { name: 'Revalidate level', exact: true }).click();
    await modal.waitFor();
    await cmd({ type: 'edit-level', levelId: first.id, title: first.title });
    const stale = page.waitForResponse((r) => r.url().endsWith('/roadmap/commands'));
    await modal.getByRole('button', { name: 'Revalidate level', exact: true }).click();
    assert.equal((await stale).status(), 409);
    assert.equal(
      await modal.getByRole('button', { name: 'Revalidate level', exact: true }).isDisabled(),
      true,
    );
    await modal.getByRole('alert').waitFor();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await panel()
      .getByRole('button', { name: 'Refresh and review retained draft', exact: true })
      .click();
    await panel().getByRole('button', { name: 'Revalidate level', exact: true }).waitFor();
    await confirm('Revalidate level');
    state = await view();
    assert.equal(state.levels.find((l) => l.id === first.id).needsRevalidation, false);
    assert.equal(state.levels.find((l) => l.id === first.id).completedAt, completedAt);
    assert.equal(state.levels.find((l) => l.status === 'current').id, empty.id);
    record(
      'revalidation cancel/stale guards and explicit success preserve historical date and current position',
    );
    await panel().getByRole('button', { name: 'Close level drawer', exact: true }).click();
    await card(empty).locator(':scope > summary').click();
    assert.equal(
      await panel().getByRole('button', { name: 'Complete level 2', exact: true }).isDisabled(),
      true,
    );
    assert.match(await panel().innerText(), /Add at least one required checkpoint/);
    assert.doesNotMatch(
      await page.locator('pq-roadmap').innerText(),
      /Manually validated|Awaiting manual|Player XP|independent of research|progression are distinct/,
    );
    record('actionable blockers retained and redundant roadmap explanations removed');
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
    result.requestCount = requests;
  } catch (e) {
    result.status = 'FAIL';
    result.error = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    fs.writeFileSync(path.join(out, 'failure.html'), await page.content().catch(() => ''));
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(
      path.join(out, dialogOnly ? 'dialog-resize-results.json' : 'results.json'),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  }
}
module.exports = main;
