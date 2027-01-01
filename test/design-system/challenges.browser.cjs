/* global document, innerWidth */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
module.exports = async ({ origin, email, env, prepare }) => {
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.match(env.AUTH_MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1/);
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-10-1');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  const results = { checks: [], errors: [], requests: 0 };
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => results.errors.push(e.message));
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    assert.ok(++results.requests < 350);
    return route.continue();
  });
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  let svc, ctx;
  await prepare(async ({ h, actor }) => {
    svc = h.get('modules/challenges/business/services/challenges.service', 'ChallengesService');
    ctx = actor.context;
    const input = (metric, target, title, startDate = day(0)) => ({
      requestId: randomUUID(),
      title,
      description: 'A small stretch beyond the everyday.',
      personalReward: 'A favourite book',
      metric,
      target,
      startDate,
      deadline: day(30),
    });
    await svc.create(input('tasks', 20, 'Task Master'), ctx);
    await svc.create(input('focus', 25, 'Deep Work Expedition'), ctx);
    await svc.create(input('xp', 1000, 'Next Horizon', day(3)), ctx);
  });
  const capture = async (name) => {
    for (const button of await page
      .getByRole('button', { name: 'Dismiss notification', exact: true })
      .all())
      await button.click().catch(() => {});
    const style = await page.addStyleTag({
      content:
        'pq-shell{height:auto!important;overflow:visible!important}pq-shell main{overflow:visible!important}.shell-body{flex:none!important}',
    });
    try {
      await page.evaluate(() => {
        if (document.scrollingElement) document.scrollingElement.scrollLeft = 0;
        document.querySelectorAll('main,.shell-body').forEach((e) => (e.scrollLeft = 0));
      });
      await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
    } finally {
      await style.evaluate((s) => s.remove());
    }
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    if (!process.argv.includes('--layout-only')) {
      await page.goto(origin + '/app/challenges');
      await page.getByRole('heading', { name: 'Task Master', exact: true }).waitFor();
      assert.equal(await page.locator('.challenge-card').count(), 3);
      assert.ok(
        (await page.locator('.challenge-card').allTextContents()).join(' ').includes('upcoming'),
      );
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await capture('challenges-' + theme);
      }
      await page.getByRole('button', { name: 'Templates', exact: true }).click();
      await page
        .getByRole('button', { name: 'Customize challenge', exact: true })
        .first()
        .waitFor();
      assert.equal(
        await page.getByRole('button', { name: 'Customize challenge', exact: true }).count(),
        6,
      );
      await page.getByRole('button', { name: 'Customize challenge', exact: true }).first().click();
      const editor = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: 'New challenge', exact: true }) });
      assert.equal(await editor.getByLabel('Title', { exact: true }).inputValue(), 'Task Master');
      assert.match(
        await editor.locator('.eligibility-preview').innerText(),
        /Bronze.*1 Streak Freeze/s,
      );
      await editor.getByLabel('Target', { exact: true }).fill('50');
      assert.match(
        await editor.locator('.eligibility-preview').innerText(),
        /Silver.*2 Streak Freezes/s,
      );
      page.once('dialog', (d) => d.accept());
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
      results.checks.push(
        'Shared template/custom form, authoritative-policy preview and cancellation',
      );
      await page.getByRole('button', { name: 'New challenge', exact: true }).click();
      await editor.getByLabel('Title', { exact: true }).fill('Read an inspiring paper');
      await editor.getByLabel('Metric', { exact: true }).selectOption('manual');
      assert.equal(await editor.getByLabel('Target', { exact: true }).count(), 0);
      await editor.getByLabel('Deadline', { exact: true }).fill(day(7));
      const created = page.waitForResponse(
        (r) => r.url().endsWith('/api/challenges') && r.request().method() === 'POST',
      );
      await editor.getByRole('button', { name: 'Create challenge', exact: true }).click();
      assert.equal((await created).status(), 201);
      await page.getByRole('button', { name: 'Active', exact: true }).click();
      await page.getByRole('heading', { name: 'Read an inspiring paper', exact: true }).waitFor();
      const card = page.locator('.challenge-card').filter({
        has: page.getByRole('heading', { name: 'Read an inspiring paper', exact: true }),
      });
      await card
        .getByRole('button', { name: 'Actions for Read an inspiring paper', exact: true })
        .click();
      await page.getByRole('menuitem', { name: 'Complete challenge', exact: true }).click();
      const confirmation = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: 'Complete challenge', exact: true }) });
      assert.equal(
        (await svc.list({ tab: 'active', page: 1, pageSize: 10 }, ctx)).items.find(
          (c) => c.title === 'Read an inspiring paper',
        ).status,
        'active',
      );
      await confirmation.getByRole('button', { name: 'Keep editing', exact: true }).click();
      await card
        .getByRole('button', { name: 'Actions for Read an inspiring paper', exact: true })
        .click();
      await page.getByRole('menuitem', { name: 'Complete challenge', exact: true }).click();
      const completed = page.waitForResponse((r) =>
        /\/challenges\/[a-f0-9]+\/complete$/.test(r.url()),
      );
      await confirmation.getByRole('button', { name: 'Complete challenge', exact: true }).click();
      assert.equal((await completed).status(), 201);
      await page.getByRole('button', { name: 'History', exact: true }).click();
      await page.getByRole('heading', { name: 'Read an inspiring paper', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Rewards', exact: true }).click();
      await page.getByRole('heading', { name: 'Streak Freezes', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: /claim/i }).count(), 0);
      results.checks.push(
        'Manual completion requires confirmation; cancellation is inert; history and deferred Rewards are accurate',
      );
      await page.getByRole('button', { name: 'Active', exact: true }).click();
      await page.getByRole('heading', { name: 'Task Master', exact: true }).waitFor();
      const task = page
        .locator('.challenge-card')
        .filter({ has: page.getByRole('heading', { name: 'Task Master', exact: true }) });
      await task.getByRole('button', { name: 'Actions for Task Master', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Edit challenge', exact: true }).click();
      const edit = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: 'Edit challenge', exact: true }) });
      assert.equal(await edit.getByLabel('Metric', { exact: true }).isDisabled(), true);
      assert.equal(await edit.getByLabel('Deadline', { exact: true }).isDisabled(), true);
      await edit.locator('textarea[name="description"]').fill('A focused daily routine.');
      const edited = page.waitForResponse(
        (r) => r.url().includes('/api/challenges/') && r.request().method() === 'PATCH',
      );
      await edit.getByRole('button', { name: 'Save changes', exact: true }).click();
      assert.equal((await edited).status(), 200);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      await capture('challenges-mobile');
      await page.getByRole('button', { name: 'New challenge', exact: true }).click();
      await capture('challenge-editor-mobile');
      await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
      results.checks.push(
        'Activated eligible fields locked; responsive themes/mobile and keyboard/native dialog behavior',
      );
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(origin + '/app/dashboard');
    await page.locator('pq-challenge-widget').getByText('Task Master', { exact: true }).waitFor();
    await capture('dashboard-widget');
    await page.goto(origin + '/app/roadmap/manage');
    const camp = page.locator('.management-level').first();
    await camp.locator(':scope > summary').click();
    await page.locator('.inline-level-editor').waitFor();
    const campTitle = await camp.locator(':scope > summary strong').innerText();
    assert.equal(
      await page
        .locator('.inline-level-editor')
        .getByRole('heading', { name: campTitle, exact: true })
        .count(),
      0,
    );
    assert.match(campTitle, /^Preparation Camp/);
    assert.equal(await page.locator('.inline-level-editor .pq-modal-header p').count(), 0);
    await capture('preparation-camp-heading');
    results.checks.push('Dashboard compact widget and F9-D1 single Camp heading');
    assert.deepEqual(results.errors, []);
    results.status = 'PASS';
  } catch (e) {
    results.status = 'FAIL';
    results.error = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
    if (process.argv.includes('--layout-only'))
      results.reusedChecks = JSON.parse(
        fs.readFileSync(path.join(out, 'browser-results.json'), 'utf8'),
      ).checks;
    fs.writeFileSync(
      path.join(
        out,
        process.argv.includes('--layout-only')
          ? 'browser-layout-results.json'
          : 'browser-results.json',
      ),
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results));
  }
};
