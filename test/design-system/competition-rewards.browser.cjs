/* global document, innerWidth, getComputedStyle */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs')),
  { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs')),
  { Types } = require(path.join(backend, 'node_modules/mongoose'));
module.exports = async ({ origin, email, env, prepare }) => {
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-10-3');
  fs.mkdirSync(out, { recursive: true });
  const result = { checks: [], errors: [], requests: 0 };
  let invite, actorId;
  await prepare(async ({ h, actor }) => {
    actorId = actor.context.userId;
    const { grantFreezes, createCompetitionPenalty } = require(
      path.join(backend, 'dist-auth/modules/challenges/business/services/reward-accounting'),
    );
    await h.writer.run(actor.context, ['PLAN_UPDATE'], async (s) => {
      await grantFreezes(
        h.connection,
        s,
        actor.context,
        'synthetic:earned',
        'Competition grant',
        3,
        h.clock.now(),
        'competition-rewards-v1',
      );
      await createCompetitionPenalty(
        h.connection,
        s,
        actor.context,
        'synthetic:forfeit',
        'Competition penalty',
        h.clock.now(),
      );
    });
    const now = h.clock.now(),
      date = now.toISOString().slice(0, 10),
      start = new Date(date + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    await h.connection.collection('weekly_plans').insertOne({
      workspaceId: new Types.ObjectId(actor.context.workspaceId),
      schemaVersion: 1,
      weekId: start.toISOString().slice(0, 10),
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      title: 'Immediate reward week',
      objectives: [],
      goalMigrationVersion: 1,
      tasks: [
        {
          id: 'reward-task',
          date,
          title: 'Earn a Freeze',
          description: '',
          estimatedMinutes: 30,
          xpReward: 200,
          priority: 'high',
          isOptional: false,
          deliverable: '',
          actualMinutes: 0,
          status: 'pending',
          completedAt: null,
          firstCompletedAt: null,
        },
      ],
      createdAt: now,
      updatedAt: now,
      editVersion: randomUUID(),
    });
    await h
      .get('modules/challenges/business/services/challenges.service', 'ChallengesService')
      .create(
        {
          requestId: randomUUID(),
          title: 'Weekly XP reward',
          metric: 'xp',
          target: 200,
          startDate: date,
          deadline: new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10),
        },
        actor.context,
      );
    const other = await h.actor('stakes-owner@example.test');
    await h
      .get(
        'modules/research-initialization/business/services/research-initialization.service',
        'ResearchInitializationService',
      )
      .chooseEmpty(other.context);
    const { socialKey } = require(
      path.join(backend, 'dist-auth/modules/social/persistence/repositories/social.repository'),
    );
    const ids = [actor.context.userId, other.context.userId].sort();
    await h.connection.collection('friendships').insertOne({
      _id: socialKey(...ids),
      users: ids,
      status: 'accepted',
      requester: ids[0],
      recipient: ids[1],
      version: 1,
      createdAt: now,
      updatedAt: now,
      acceptedAt: now,
      cooldownUntil: null,
    });
    const svc = h.get(
        'modules/competitions/business/services/competitions.service',
        'CompetitionsService',
      ),
      tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
    invite = await svc.create(other.context.identity, {
      title: 'High Stakes invitation',
      type: 'challenge',
      metric: 'xp',
      startDate: tomorrow,
      endDate: tomorrow,
      timezone: other.context.identity.user.timezone,
      mode: 'high-stakes',
      acceptHighStakes: true,
    });
    await svc.invite(other.context.identity, invite.id, actor.context.userId, invite.version);
  });
  const browser = await launchBrowser(),
    context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    if (++result.requests > 450) {
      result.errors.push('Request ceiling');
      return route.abort();
    }
    return route.continue();
  });
  const shot = async (name) => {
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
    if (process.argv.includes('--presentation-only')) {
      await page.goto(origin + '/app/challenges?tab=rewards');
      await page.locator('.freeze-balance').filter({ hasText: '2' }).waitFor();
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await shot('inventory-' + theme);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await shot('inventory-mobile');
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(origin + '/app/competitions');
      await page.getByRole('button', { name: 'Create competition', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'Create competition', exact: true });
      await form.getByLabel('Competition mode', { exact: true }).selectOption('high-stakes');
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        for (const row of await form.locator('.check-option').all()) {
          const geometry = await row.evaluate((e) => ({
            display: getComputedStyle(e).display,
            width: e.querySelector('input').getBoundingClientRect().width,
          }));
          assert.equal(geometry.display, 'flex');
          assert.ok(geometry.width < 25);
        }
        await form
          .getByRole('checkbox', { name: 'I accept the High Stakes rules and consequences.' })
          .scrollIntoViewIfNeeded();
        await shot('high-stakes-layout-' + theme);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await shot('high-stakes-mobile');
      result.checks.push(
        'Aligned compact risk checkboxes in both themes, responsive create form and inventory screenshots',
      );
      assert.deepEqual(result.errors, []);
      result.status = 'PASS';
      return;
    }
    if (!process.argv.includes('--social-only')) {
      await page.goto(origin + '/app/weekly-plan');
      await page.getByRole('heading', { name: 'Earn a Freeze', exact: true }).waitFor();
      const response = page.waitForResponse((r) => r.url().includes('/tasks/reward-task/complete'));
      await page.getByRole('button', { name: 'Complete task', exact: true }).click();
      const r = await response;
      assert.equal(r.status(), 200);
      assert.equal((await r.json()).gamification.freezeBalance, 3);
      await page
        .getByRole('link', { name: 'Streak Freezes: 3. View rewards', exact: true })
        .waitFor();
      result.checks.push(
        'Real Weekly Plan completion returns final-hook reward and immediately updates header without reload',
      );
      await prepare(async ({ h, actor }) => {
        const { createCompetitionPenalty } = require(
          path.join(backend, 'dist-auth/modules/challenges/business/services/reward-accounting'),
        );
        await h.writer.run(actor.context, ['PLAN_UPDATE'], async (s) => {
          for (let i = 0; i < 6; i++)
            await createCompetitionPenalty(
              h.connection,
              s,
              actor.context,
              'later:' + i,
              'High Stakes settlement ' + i,
              h.clock.now(),
            );
        });
      });
      await page
        .getByRole('link', { name: 'Streak Freezes: 0. View rewards', exact: true })
        .waitFor({ timeout: 45000 });
      result.checks.push(
        'External settlement invalidates header through existing scoped notification polling, no added timer',
      );
      await page
        .getByRole('link', { name: 'Streak Freezes: 0. View rewards', exact: true })
        .click();
      await page.locator('.pending-obligation').filter({ hasText: '100 XP in pending' }).waitFor();
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await shot('rewards-' + theme);
      }
      assert.ok(await page.locator('[data-kind="penalty"]').count());
      assert.equal(
        await page.locator('[data-kind="xp-deduction"],[data-kind="freeze-forfeiture"]').count(),
        0,
      );
      result.checks.push(
        'Semantic earned/forfeited/XP/pending history and strong inventory in both themes',
      );
      await page.setViewportSize({ width: 390, height: 844 });
      const sizes = await page.locator('pq-gamification-header .indicator').evaluateAll((es) =>
        es.map((e) => ({
          width: e.getBoundingClientRect().width,
          height: e.getBoundingClientRect().height,
          whiteSpace: getComputedStyle(e.querySelector('span')).whiteSpace,
        })),
      );
      assert.equal(sizes.length, 4);
      assert.ok(
        Math.max(...sizes.map((s) => s.width)) - Math.min(...sizes.map((s) => s.width)) < 1,
      );
      assert.ok(sizes.every((s) => s.height >= 44 && s.whiteSpace === 'nowrap'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await shot('rewards-mobile');
      result.checks.push('Four equal touch-sized single-line mobile indicators; no page overflow');
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(origin + '/app/competitions');
    await page.getByRole('button', { name: 'Create competition', exact: true }).click();
    let form = page.getByRole('dialog', { name: 'Create competition', exact: true });
    assert.equal(
      await form.getByLabel('Competition mode', { exact: true }).inputValue(),
      'classic',
    );
    await form.getByLabel('Competition name', { exact: true }).fill('Classic UI creation');
    let created = page.waitForResponse(
      (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name: 'Create competition', exact: true }).click();
    assert.equal((await created).status(), 201);
    await form.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('pq-competition-drawer').count(), 0);
    await page.getByRole('button', { name: 'Create competition', exact: true }).click();
    form = page.getByRole('dialog', { name: 'Create competition', exact: true });
    await form.getByLabel('Competition name', { exact: true }).fill('High Stakes UI creation');
    await form.getByLabel('Competition mode', { exact: true }).selectOption('high-stakes');
    assert.match(await form.innerText(), /100 XP/);
    await form
      .getByRole('checkbox', { name: 'I accept the High Stakes rules and consequences.' })
      .check();
    await shot('high-stakes-create');
    created = page.waitForResponse(
      (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name: 'Create competition', exact: true }).click();
    assert.equal((await created).status(), 201);
    await form.waitFor({ state: 'hidden' });
    result.checks.push(
      'Classic defaults and explicit High Stakes creator consent; both real synthetic creations',
    );
    await page.goto(origin + '/app/competitions?competition=' + invite.id);
    const drawer = page.getByRole('dialog', { name: 'High Stakes invitation', exact: true });
    await drawer.getByRole('button', { name: 'Accept invitation', exact: true }).click();
    let modal = page.getByRole('dialog', { name: 'Accept High Stakes', exact: true });
    await modal.waitFor();
    await prepare(async ({ h }) =>
      assert.equal(
        (
          await h.connection
            .collection('competition_members')
            .findOne({ competitionId: invite.id, userId: actorId })
        ).status,
        'invited',
      ),
    );
    await shot('high-stakes-consent');
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await drawer.getByRole('button', { name: 'Accept invitation', exact: true }).click();
    modal = page.getByRole('dialog', { name: 'Accept High Stakes', exact: true });
    const accepted = page.waitForResponse(
      (r) => r.url().endsWith('/accept') && r.request().method() === 'POST',
    );
    await modal.getByRole('button', { name: 'Accept High Stakes', exact: true }).click();
    assert.equal((await accepted).status(), 201);
    await modal.waitFor({ state: 'hidden' });
    result.checks.push(
      'High Stakes invitation shows risk; modal opening/cancellation does not join; explicit consent joins once',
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
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
};
