/* global document, MutationObserver, getComputedStyle, innerWidth */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
module.exports = async ({ origin, email, env, prepare }) => {
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-10-1/corrections');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  const result = { checks: [], errors: [], requests: 0 };
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    if (++result.requests >= 500) {
      result.errors.push('Synthetic browser request ceiling reached');
      return route.abort();
    }
    return route.continue();
  });
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  let svc, actorContext, connection;
  await prepare(async ({ h, actor }) => {
    svc = h.get('modules/challenges/business/services/challenges.service', 'ChallengesService');
    actorContext = actor.context;
    connection = h.connection;
    for (const [metric, target, title, offset] of [
      ['tasks', 20, 'Bronze expedition', 0],
      ['focus', 25, 'Silver expedition', 0],
      ['xp', 1000, 'Gold horizon', 3],
      ['xp', 1, 'Automatic milestone', 0],
    ])
      await svc.create(
        {
          requestId: randomUUID(),
          title,
          metric,
          target,
          startDate: day(offset),
          deadline: day(30),
        },
        actorContext,
      );
    await svc.create(
      {
        requestId: randomUUID(),
        title: 'Legacy unitless challenge',
        metric: 'manual',
        target: 20,
        startDate: day(0),
        deadline: day(10),
      },
      actorContext,
    );
  });
  const card = (title) =>
    page
      .locator('.challenge-card')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const action = async (title, label) => {
    await card(title)
      .getByRole('button', { name: 'Actions for ' + title, exact: true })
      .click();
    await page.getByRole('menuitem', { name: label, exact: true }).click();
  };
  const capture = async (name) => {
    const style = await page.addStyleTag({
      content:
        'pq-shell{height:auto!important;overflow:visible!important}pq-shell main{overflow:visible!important}.shell-body{flex:none!important}',
    });
    try {
      await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
    } finally {
      await style.evaluate((s) => s.remove());
    }
  };
  const observe = () =>
    page.evaluate(() => {
      globalThis.challengeFeedback = [];
      const record = () =>
        document.querySelectorAll('.toast').forEach((e) => {
          const item = {
            text: e.textContent,
            celebration: e.classList.contains('achievement-toast'),
          };
          if (
            !globalThis.challengeFeedback.some(
              (x) => x.text === item.text && x.celebration === item.celebration,
            )
          )
            globalThis.challengeFeedback.push(item);
        });
      globalThis.challengeObserver = new MutationObserver(record);
      globalThis.challengeObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      record();
    });
  const editor = () => page.getByRole('dialog', { name: 'New challenge', exact: true });
  const create = async (title, measurable = false) => {
    await page.getByRole('button', { name: 'New challenge', exact: true }).click();
    const form = editor();
    await form.getByLabel('Title', { exact: true }).fill(title);
    await form.getByLabel('Metric', { exact: true }).selectOption('manual');
    assert.equal(await form.getByLabel('Target', { exact: true }).count(), 0);
    assert.equal(await form.getByLabel('Unit', { exact: true }).count(), 0);
    if (measurable) {
      await form.getByLabel('Tracking mode', { exact: true }).selectOption('measurable');
      await form.getByLabel('Target', { exact: true }).fill('2.5');
      await form.getByLabel('Unit', { exact: true }).fill('papers');
    }
    await form.getByLabel('Deadline', { exact: true }).fill(day(7));
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/challenges') && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name: 'Create challenge', exact: true }).click();
    assert.equal((await response).status(), 201);
    await card(title).waitFor();
  };
  const assertCelebration = async (title) => {
    const toast = page.locator('.achievement-toast').filter({ hasText: title });
    await toast.waitFor();
    assert.match(await toast.innerText(), /Challenge completed/);
    const feedback = await page.evaluate(() => globalThis.challengeFeedback);
    assert.equal(
      feedback.some((x) => !x.celebration && x.text.includes('Challenge completed.')),
      false,
    );
    await capture('celebration');
    await toast.getByRole('button', { name: 'Dismiss notification', exact: true }).click();
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    await page.goto(origin + '/app/challenges');
    await card('Bronze expedition').waitFor();
    assert.match(await card('Gold horizon').innerText(), /Starts in 3 days/);
    assert.match(await card('Legacy unitless challenge').innerText(), /Not completed/);
    assert.doesNotMatch(await card('Legacy unitless challenge').innerText(), /0\s*\/\s*20/);
    for (const theme of process.argv.includes('--interaction-only') ? [] : ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const colors = await page
        .locator('.challenge-tier[data-tier]:not([data-tier="personal"])')
        .evaluateAll((es) => es.map((e) => getComputedStyle(e).color));
      assert.equal(new Set(colors).size, 3);
      assert.equal(await page.locator('.reward-preview pq-icon').count(), 3);
      assert.match(await card('Bronze expedition').innerText(), /1 Streak Freeze.*Preview/);
      assert.match(await card('Bronze expedition').innerText(), /on completion/);
      const trigger = card('Bronze expedition').getByRole('button', {
        name: 'Actions for Bronze expedition',
        exact: true,
      });
      await trigger.evaluate(async (e) => {
        await Promise.all(e.getAnimations().map((a) => a.finished));
      });
      const style = await trigger.evaluate((e) => ({
        bg: getComputedStyle(e).backgroundColor,
        color: getComputedStyle(e).color,
      }));
      assert.equal(style.bg, 'rgba(0, 0, 0, 0)');
      if (theme === 'light') {
        const rgb = style.color.match(/\d+/g).slice(0, 3).map(Number);
        assert.ok(
          rgb.every((n) => n < 160),
          'neutral icon retains readable light-theme contrast',
        );
      }
      await capture('challenges-' + theme);
    }
    result.checks.push(
      process.argv.includes('--interaction-only')
        ? 'Upcoming start countdown and legacy unitless display'
        : 'Tier medals, Freeze previews, metric placement, upcoming start countdown, legacy display and neutral icon contrast in both themes',
    );
    if (!process.argv.includes('--layout-only')) {
      await create('Simple acceptance');
      await action('Simple acceptance', 'Complete challenge');
      const confirm = page.getByRole('dialog', { name: 'Complete challenge', exact: true });
      assert.equal(
        (await svc.list({ tab: 'active', page: 1, pageSize: 20 }, actorContext)).items.find(
          (r) => r.title === 'Simple acceptance',
        ).status,
        'active',
      );
      await confirm.getByRole('button', { name: 'Keep editing', exact: true }).click();
      await observe();
      await action('Simple acceptance', 'Complete challenge');
      await confirm.getByRole('button', { name: 'Complete challenge', exact: true }).click();
      await assertCelebration('Simple acceptance');
      await create('Measurable acceptance', true);
      assert.match(await card('Measurable acceptance').innerText(), /0\s*\/\s*2.5\s*papers/);
      await card('Measurable acceptance')
        .getByRole('button', { name: 'Actions for Measurable acceptance', exact: true })
        .click();
      assert.equal(
        await page.getByRole('menuitem', { name: 'Complete challenge', exact: true }).isDisabled(),
        true,
      );
      await page.keyboard.press('Escape');
      await action('Measurable acceptance', 'Update progress');
      const progress = page.getByRole('dialog', { name: 'Update progress', exact: true });
      await progress.getByRole('spinbutton').fill('2.5');
      const updated = page.waitForResponse(
        (r) => r.url().endsWith('/progress') && r.request().method() === 'POST',
      );
      await progress.getByRole('button', { name: 'Save progress', exact: true }).click();
      assert.equal((await updated).status(), 201);
      await card('Measurable acceptance')
        .getByText(/^2[.,]5$/, { exact: true })
        .first()
        .waitFor();
      assert.equal(
        (await svc.list({ tab: 'active', page: 1, pageSize: 20 }, actorContext)).items.find(
          (r) => r.title === 'Measurable acceptance',
        ).status,
        'active',
      );
      await observe();
      await action('Measurable acceptance', 'Complete challenge');
      await confirm.getByRole('button', { name: 'Complete challenge', exact: true }).click();
      await assertCelebration('Measurable acceptance');
      result.checks.push(
        'Simple form without numeric inputs, inert confirmation/cancel, measured unit progress, explicit at-target completion and dedicated celebration without transient ordinary success',
      );
      // Native synthetic earnings are not a browser mutation; the next explicit creation exercises live command tracking.
      const { Types } = require(path.join(backend, 'node_modules/mongoose'));
      await connection.collection('xp_transactions').insertOne({
        workspaceId: new Types.ObjectId(actorContext.workspaceId),
        userId: new Types.ObjectId(actorContext.userId),
        sourceType: 'synthetic',
        sourceId: randomUUID(),
        amount: 1,
        awardedAt: new Date(),
      });
      await observe();
      await create('After automatic milestone');
      await assertCelebration('Automatic milestone');
      await page.reload();
      await card('Bronze expedition').waitFor();
      assert.equal(await page.locator('.achievement-toast').count(), 0);
      await page.getByRole('button', { name: 'History', exact: true }).click();
      await card('Automatic milestone').waitFor();
      assert.equal(await page.locator('.achievement-toast').count(), 0);
      assert.equal(
        await connection
          .collection('notifications')
          .countDocuments({ sourceKey: /^challenge-completed:/, presentedAt: { $exists: true } }),
        3,
      );
      result.checks.push(
        'Automatic live completion, durable presented claim, no replay after dismissal, reload or history synchronization',
      );
      fs.writeFileSync(path.join(out, 'interaction-results.json'), JSON.stringify(result, null, 2));
    }
    if (!process.argv.includes('--mobile-only')) {
      await page.goto(origin + '/app/dashboard');
      await page.locator('.widget-grid pq-challenge-widget').waitFor();
      const positions = await page.evaluate(() => ({
        summary: document.querySelector('.metrics').getBoundingClientRect().top,
        challenge: document.querySelector('pq-challenge-widget').getBoundingClientRect().top,
      }));
      assert.ok(positions.challenge > positions.summary);
      await capture('dashboard-grid');
      await page.goto(origin + '/app/roadmap/manage');
      const camp = page.locator('.management-level').first();
      await camp.locator(':scope > summary').click();
      await camp.locator('.inline-level-editor').waitFor();
      assert.equal(await camp.locator('.inline-level-editor .pq-modal-header').count(), 0);
      assert.equal(await camp.getByRole('button', { name: /close/i }).count(), 0);
      await capture('preparation-camp');
    }
    await page.goto(origin + '/app/challenges');
    await card('Bronze expedition').waitFor();
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      await capture('mobile-' + theme);
    }
    result.checks.push(
      process.argv.includes('--mobile-only')
        ? 'Responsive dark/light mobile without overflow'
        : 'Dashboard widget inside grid after summaries; Camp inline header/close removed; responsive dark/light mobile without overflow',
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
        fs.readFileSync(path.join(out, 'interaction-results.json'), 'utf8'),
      ).checks;
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
};
