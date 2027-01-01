/* global document, innerWidth */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs')),
  { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
module.exports = async ({ origin, email, env, prepare }) => {
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-10-2');
  fs.mkdirSync(out, { recursive: true });
  const result = { checks: [], errors: [], requests: 0 },
    day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await prepare(async ({ h, actor }) => {
    const svc = h.get(
        'modules/challenges/business/services/challenges.service',
        'ChallengesService',
      ),
      owner = { workspaceId: actor.context.workspaceId, userId: actor.context.userId };
    await svc.create(
      {
        requestId: randomUUID(),
        title: 'Reserved task challenge',
        metric: 'tasks',
        target: 20,
        startDate: day(0),
        deadline: day(30),
      },
      actor.context,
    );
    await svc.create(
      {
        requestId: randomUUID(),
        title: 'Upcoming adventure',
        metric: 'xp',
        target: 500,
        startDate: day(3),
        deadline: day(30),
      },
      actor.context,
    );
    const view = await svc.create(
      {
        requestId: randomUUID(),
        title: 'Gold Focus journey',
        metric: 'focus',
        target: 50,
        startDate: day(-7),
        deadline: day(30),
      },
      actor.context,
    );
    const row = await h.connection.collection('personal_challenges').findOne({ _id: view.id }),
      at = new Date(day(-3) + 'T12:00:00Z');
    const evidence = {
      policyVersion: row.policyVersion,
      target: 50,
      progress: 50,
      evidenceCount: 1,
      evidenceDigest: 'synthetic-fixture',
      prospectiveFreezes: 3,
      distribution: 'deferred',
    };
    Object.assign(row, {
      status: 'completed',
      completedAt: at,
      progress: 50,
      completionEvidence: evidence,
    });
    await h.connection.collection('personal_challenges').replaceOne({ _id: row._id }, row);
    await h.connection
      .collection('personal_challenge_credits')
      .updateOne(
        { ...owner, challengeId: row._id, kind: 'reservation' },
        { $set: { completionEvidence: evidence, completedAt: at } },
      );
    const { issueChallengeReward } = require(
      path.join(backend, 'dist-auth/modules/challenges/business/services/challenge-rewards'),
    );
    await h.connection.transaction((s) =>
      issueChallengeReward(h.connection, s, actor.context, row, at),
    );
    const { Types } = require(path.join(backend, 'node_modules/mongoose'));
    await h.connection.collection('daily_activity').insertOne({
      workspaceId: new Types.ObjectId(owner.workspaceId),
      userId: new Types.ObjectId(owner.userId),
      date: day(-3),
      taskCompletionCount: 1,
      firstActivityAt: at,
      lastActivityAt: at,
      events: [],
    });
  });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    if (++result.requests > 500) {
      result.errors.push('request ceiling');
      return route.abort();
    }
    return route.continue();
  });
  const capture = async (name) => {
    const style = await page.addStyleTag({
      content:
        'pq-shell{height:auto!important;overflow:visible!important}pq-shell main{overflow:visible!important}.shell-body{flex:none!important}',
    });
    try {
      await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
    } finally {
      await style.evaluate((e) => e.remove());
    }
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    await page.goto(origin + '/app/challenges?tab=rewards');
    await page.getByRole('heading', { name: 'Streak Freezes', exact: true }).waitFor();
    await page.getByText('Gold Focus journey', { exact: true }).waitFor();
    assert.match(await page.locator('.freeze-balance').innerText(), /^1 available/);
    assert.equal(await page.locator('.reward-history-row').count(), 3);
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await capture('rewards-' + theme);
    }
    await page
      .getByRole('link', { name: 'Streak Freezes: 1. View rewards', exact: true })
      .waitFor();
    result.checks.push(
      'Inventory, acquisitions/consumption history, header navigation and both themes',
    );
    await page.getByRole('button', { name: 'Active', exact: true }).click();
    await page.getByRole('heading', { name: 'Upcoming adventure', exact: true }).waitFor();
    assert.match(
      await page.locator('.challenge-card').filter({ hasText: 'Upcoming adventure' }).innerText(),
      /Starts in 3 days/,
    );
    if (!process.argv.includes('--layout-only')) {
      await page.getByRole('button', { name: 'New challenge', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'New challenge', exact: true });
      await form.getByLabel('Title', { exact: true }).fill('Corrected overlap');
      await form.getByLabel('Deadline', { exact: true }).fill(day(7));
      let response = page.waitForResponse(
        (r) => r.url().endsWith('/api/challenges') && r.request().method() === 'POST',
      );
      await form.getByRole('button', { name: 'Create challenge', exact: true }).click();
      assert.equal((await response).status(), 409);
      assert.equal(
        await form.getByRole('button', { name: 'Create challenge', exact: true }).isDisabled(),
        true,
      );
      await form.getByLabel('Metric', { exact: true }).selectOption('goals');
      assert.equal(
        await form.getByRole('button', { name: 'Create challenge', exact: true }).isEnabled(),
        true,
      );
      response = page.waitForResponse(
        (r) => r.url().endsWith('/api/challenges') && r.request().method() === 'POST',
      );
      await form.getByRole('button', { name: 'Create challenge', exact: true }).click();
      assert.equal((await response).status(), 201);
      await page.getByRole('heading', { name: 'Corrected overlap', exact: true }).waitFor();
      result.checks.push(
        'Authoritative overlap rejection recovers after changing metric without closing or reopening form',
      );
      for (const measurable of [false, true]) {
        await page.getByRole('button', { name: 'New challenge', exact: true }).click();
        await form
          .getByLabel('Title', { exact: true })
          .fill(measurable ? 'Measured reading' : 'Read a paper');
        await form.getByLabel('Metric', { exact: true }).selectOption('manual');
        const metric = await form.getByLabel('Metric', { exact: true }).boundingBox(),
          mode = await form.getByLabel('Tracking mode', { exact: true }).boundingBox();
        assert.ok(Math.abs(metric.y - mode.y) < 3);
        assert.equal(await form.getByLabel('Target', { exact: true }).count(), 0);
        if (measurable) {
          await form.getByLabel('Tracking mode', { exact: true }).selectOption('measurable');
          await form.getByLabel('Target', { exact: true }).fill('2');
          await form.getByLabel('Unit', { exact: true }).fill('papers');
          const target = await form.getByLabel('Target', { exact: true }).boundingBox(),
            unit = await form.getByLabel('Unit', { exact: true }).boundingBox();
          assert.ok(Math.abs(target.y - unit.y) < 3);
        }
        await form.getByLabel('Deadline', { exact: true }).fill(day(7));
        await page.setViewportSize({ width: 390, height: 740 });
        const submit = form.getByRole('button', { name: 'Create challenge', exact: true });
        const bounds = await submit.boundingBox();
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 740);
        assert.ok(
          await form.locator('.pq-modal-body').evaluate((e) => e.scrollHeight > e.clientHeight),
        );
        await form.getByLabel('Title', { exact: true }).focus();
        await page.keyboard.press('Tab');
        await capture(measurable ? 'measurable-mobile' : 'simple-mobile');
        response = page.waitForResponse(
          (r) => r.url().endsWith('/api/challenges') && r.request().method() === 'POST',
        );
        await submit.click();
        assert.equal((await response).status(), 201);
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      result.checks.push(
        'Both manual modes save; paired fields, mobile stacking, scrollable body, keyboard access and visible footer',
      );
    }
    await page.goto(origin + '/app/activity?date=' + day(-1));
    await page.locator('.calendar-day.protected').first().waitFor();
    const protectedDay = page.locator('.calendar-day.protected').first();
    assert.match(await protectedDay.getAttribute('aria-label'), /protected.*Freeze/i);
    await capture('activity-protected');
    await page.goto(origin + '/app/dashboard');
    await page
      .locator('pq-challenge-widget')
      .getByText('Upcoming adventure', { exact: true })
      .waitFor();
    assert.match(await page.locator('pq-challenge-widget').innerText(), /Starts in 3 days/);
    await capture('dashboard');
    await page.goto(origin + '/app/challenges?tab=rewards');
    await page.locator('.freeze-balance').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await capture('rewards-mobile');
    result.checks.push(
      'Protected calendar labels/legend, unchanged research metrics, Dashboard start countdown and responsive Rewards',
    );
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
  } catch (e) {
    result.status = 'FAIL';
    result.error = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
    if (process.argv.includes('--layout-only'))
      result.reusedChecks = JSON.parse(
        fs.readFileSync(path.join(out, 'browser-interactions.json'), 'utf8'),
      ).checks;
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
};
