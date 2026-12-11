/* global document, window, MutationObserver */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
async function run({
  page,
  other,
  h,
  target,
  manifest,
  config,
  login,
  choose,
  confirm,
  shot,
  refresh,
  requests,
  errors,
}) {
  const accounts = manifest.accounts,
    primary = accounts.find((a) => a.alias === 'alex');
  const client = async (account) => {
    const c = h.client();
    await c.request('/auth/flow', {});
    const r = await c.request('/auth/login', { email: account.email, password: config.password });
    assert.equal(r.status, 200);
    return c;
  };
  const ok = async (c, path, body, options) => {
    const r = await c.request(path, body, options);
    assert.ok([200, 201].includes(r.status), JSON.stringify(r.body));
    return r.body;
  };
  // Pick a genuinely eligible retained pair; never reset the reusable source dataset.
  let pair;
  for (const a of accounts) {
    for (const b of accounts) {
      if (a === b) continue;
      const existing = await target
        .collection('friendships')
        .findOne({ users: { $all: [a.userId, b.userId] } });
      if (
        !existing ||
        (!['pending', 'accepted'].includes(existing.status) &&
          (!existing.cooldownUntil || existing.cooldownUntil < new Date()))
      ) {
        pair = [a, b];
        break;
      }
    }
    if (pair) break;
  }
  assert.ok(pair, 'Eligible synthetic pair required');
  const [sender, recipient] = pair;
  await login(page, sender.alias);
  await login(other, recipient.alias);
  const add = async (method, value) => {
    await page.getByRole('button', { name: 'Add friend', exact: true }).click();
    const dialog = page.locator('pq-friends pq-social-dialog');
    if (method === 'code')
      await dialog.getByRole('button', { name: 'Friend code', exact: true }).click();
    await dialog
      .getByLabel(method === 'code' ? 'Friend code' : 'Friend email address', { exact: true })
      .fill(value);
    assert.equal(
      await dialog.getByRole('button', { name: 'Check availability', exact: true }).count(),
      0,
    );
    await dialog.getByRole('button', { name: 'Send request', exact: true }).click();
    return dialog;
  };
  let dialog = await add('email', sender.email);
  await page.getByRole('alert').filter({ hasText: 'cannot invite yourself' }).waitFor();
  assert.equal(await dialog.getByLabel('Friend email address').inputValue(), sender.email);
  assert.equal(await dialog.locator('.social-error').count(), 0);
  await dialog.getByLabel('Friend email address').fill(recipient.email);
  assert.equal(await page.getByText('You cannot invite yourself.', { exact: true }).count(), 0);
  await dialog.getByRole('button', { name: 'Send request', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  dialog = await add('email', recipient.email);
  await page.getByRole('alert').filter({ hasText: 'request already exists' }).waitFor();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('tab', { name: 'Requests', exact: true }).click();
  await page.getByRole('button', { name: 'Outgoing', exact: true }).click();
  const outgoing = page
    .locator('.social-item')
    .filter({ has: page.getByRole('heading', { name: recipient.name, exact: true }) });
  await outgoing.getByRole('button', { name: 'Cancel request', exact: true }).click();
  await confirm(page, 'Cancel request');
  await other.goto('http://localhost:4200/app/notifications');
  const cancelled = other
    .locator('pq-notifications .notice-row')
    .filter({ hasText: sender.name + ' cancelled their friend request.' });
  await cancelled.waitFor();
  const oldRequest = other
    .locator('pq-notifications .notice-row')
    .filter({ hasText: sender.name + ' sent you a friend request.' })
    .first();
  assert.equal(await oldRequest.getByRole('button', { name: 'Accept', exact: true }).count(), 0);
  dialog = await add('code', recipient.friendCode);
  await dialog.waitFor({ state: 'detached' });
  await shot(page, 'refined-friend-code-sent');
  await refresh(other);
  const actionable = other
    .locator('pq-notifications .notice-row')
    .filter({ hasText: sender.name + ' sent you a friend request.' })
    .filter({ has: other.getByRole('button', { name: 'Accept', exact: true }) })
    .first();
  await actionable.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/app'));
  await login(page, 'alex');
  await page.goto('http://localhost:4200/app/competitions');
  await page.getByRole('heading', { name: 'Competitions', exact: true }).waitFor();
  await page.waitForLoadState('networkidle');
  await page.locator('main pq-loading').waitFor({ state: 'detached' });
  console.log('Direct requests, cancellation notification and code acceptance PASS.');
  // Real unchanged transport cycles: preserve the same card node and open editor draft.
  await page.evaluate(() => {
    window.__socialCard = document.querySelector('pq-competitions .social-item');
    window.__socialLoads = 0;
    const observer = new MutationObserver((rows) => {
      for (const row of rows)
        for (const node of row.addedNodes)
          if (
            node.nodeType === 1 &&
            (node.matches?.('pq-loading') || node.querySelector?.('pq-loading'))
          )
            window.__socialLoads++;
    });
    observer.observe(document.querySelector('pq-competitions'), { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Create competition', exact: true }).click();
  let editor = page.locator('pq-competition-editor');
  await editor
    .getByLabel('Competition name', { exact: true })
    .fill('Retained draft across polling');
  await editor.locator('pq-loading').waitFor({ state: 'detached' });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => (window.__socialLoads = 0));
  for (let i = 0; i < 3; i++) {
    const response = page.waitForResponse((r) => r.url().includes('/api/competitions?'));
    await refresh(page);
    await response;
    await page.waitForLoadState('networkidle');
  }
  assert.equal(
    await editor.getByLabel('Competition name').inputValue(),
    'Retained draft across polling',
  );
  assert.equal(
    await page.evaluate(
      () => window.__socialCard === document.querySelector('pq-competitions .social-item'),
    ),
    true,
  );
  assert.equal(await page.evaluate(() => window.__socialLoads), 0);
  const creation = page.waitForResponse(
    (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
  );
  await choose(page, 'Competition type', 'Score challenge');
  await shot(page, 'refined-direct-competition-form');
  await editor.getByRole('button', { name: 'Create competition', exact: true }).click();
  const created = await (await creation).json();
  assert.ok(created.id);
  await editor.waitFor({ state: 'detached' });
  let drawer = page.locator('pq-competition-drawer');
  await drawer.locator('dialog').waitFor({ state: 'visible' });
  await drawer.getByRole('button', { name: 'Edit competition', exact: true }).waitFor();
  assert.equal(
    await drawer.getByRole('button', { name: 'Edit competition', exact: true }).count(),
    1,
  );
  assert.equal(
    await drawer
      .locator('[role="tabpanel"]')
      .getByRole('button', { name: 'Edit competition', exact: true })
      .count(),
    0,
  );
  await drawer.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Create competition', exact: true }).click();
  editor = page.locator('pq-competition-editor');
  await editor.getByLabel('Competition name').fill('Direct race ' + Date.now());
  await editor.getByRole('button', { name: 'Create competition', exact: true }).click();
  await editor.waitFor({ state: 'detached' });
  await drawer.getByRole('button', { name: 'Close', exact: true }).click();
  console.log('Silent refresh and direct competition creation PASS.');
  // Fresh, domain-generated near-target races inside this disposable backend only.
  const a = await client(primary),
    friendRows = await target
      .collection('friendships')
      .find({ users: primary.userId, status: 'accepted' })
      .toArray(),
    friends = accounts
      .filter((p) => p !== primary && friendRows.some((row) => row.users.includes(p.userId)))
      .slice(0, 2);
  assert.equal(friends.length, 2);
  const b = await client(friends[0]),
    c = await client(friends[1]);
  const now = Date.now(),
    today = new Date(now).toISOString().slice(0, 10),
    races = [];
  h.clock.now = () => new Date(now - 2 * 86400000);
  const make = async (type, metric, targetValue) => {
    const comp = await ok(a, '/competitions', {
      title: 'Refined browser ' + type + ' ' + metric + ' ' + randomUUID(),
      type,
      metric,
      ...(targetValue ? { target: targetValue } : {}),
      startDate: today,
      endDate: new Date(now + 7 * 86400000).toISOString().slice(0, 10),
      timezone: 'Africa/Casablanca',
    });
    for (const [account, cl] of [
      [friends[0], b],
      [friends[1], c],
    ]) {
      await ok(a, '/competitions/' + comp.id + '/invitations', {
        userId: account.userId,
        version: comp.version,
      });
      await ok(cl, '/competitions/' + comp.id + '/accept', { version: comp.version });
    }
    return comp;
  };
  races.push(await make('race', 'tasks', 3), await make('race', 'tasks', 3));
  const challenge = await make('challenge', 'goals');
  h.clock.now = () => new Date();
  for (const comp of [...races, challenge])
    await ok(a, '/competitions/' + comp.id + '/reconcile', {});
  const tasks = [];
  for (let i = 0; i < 3; i++) {
    const id = 'refined-' + randomUUID().replaceAll('-', '');
    const preview = await ok(a, '/weekly-plans/planning/preview', {
      requestId: randomUUID(),
      kind: 'create-task',
      date: today,
      task: {
        id,
        date: today,
        title: 'Refined victory task ' + i,
        estimatedMinutes: 1,
        xpReward: 0,
        priority: 'medium',
        isOptional: true,
      },
    });
    const saved = await ok(a, '/weekly-plans/planning/confirm', {
      command: preview.command,
      revision: preview.revision,
      digest: preview.digest,
    });
    const plan = saved.plans.find((p) => p.tasks.some((t) => t.id === id));
    tasks.push({ id, planId: plan.id });
    if (i < 2)
      await ok(
        a,
        '/weekly-plans/' + plan.id + '/tasks/' + id + '/complete',
        { actualMinutes: 1 },
        { method: 'PATCH' },
      );
  }
  const goals = [];
  for (const cl of [a, b]) {
    const goal = await ok(cl, '/goals', { title: 'Synthetic tied leader', scope: 'research' });
    await ok(cl, '/goals/' + goal.id + '/complete', {}, { method: 'PATCH' });
    goals.push(goal);
  }
  await page.goto('http://localhost:4200/app/competitions');
  await page
    .getByRole('searchbox', { name: 'Search competitions', exact: true })
    .fill(challenge.title);
  await page.locator('.score-comparison').waitFor();
  await shot(page, 'refined-comparative-challenge');
  await page.goto('http://localhost:4200/app/competitions?competition=' + challenge.id);
  await drawer.getByRole('button', { name: 'Leave competition', exact: true }).waitFor();
  await drawer.getByRole('button', { name: 'Leave competition', exact: true }).click();
  await confirm(page, 'Leave competition');
  await drawer.getByText('Left competition', { exact: true }).waitFor();
  await shot(page, 'refined-drawer-actions');
  assert.equal((await ok(b, '/competitions/' + challenge.id)).state, 'active');
  console.log('Comparative cards and active creator leaving PASS.');
  const task = tasks[2];
  await page.goto('http://localhost:4200/app/weekly-plan?week=' + task.planId + '&task=' + task.id);
  const card = page.locator('[id="weekly-task-' + task.id + '"]');
  await card.getByRole('button', { name: 'Complete task', exact: true }).click();
  await page.locator('.achievement-toast').filter({ hasText: 'Competition won' }).waitFor();
  await shot(page, 'refined-victory-toast');
  const competitionIds = [];
  for (let i = 0; i < 2; i++) {
    const toast = page.locator('.achievement-toast').filter({ hasText: 'Competition won' });
    await toast.waitFor();
    const link = toast.getByRole('link', { name: 'View competition', exact: true });
    competitionIds.push(
      new URL(await link.getAttribute('href'), 'http://localhost:4200').searchParams.get(
        'competition',
      ),
    );
    await toast.getByRole('button', { name: 'Dismiss notification' }).click();
  }
  assert.deepEqual(new Set(competitionIds), new Set(races.map((r) => r.id)));
  for (let i = 0; i < 2; i++) {
    await refresh(page);
    await page.waitForLoadState('networkidle');
  }
  assert.equal(
    await page.locator('.achievement-toast').filter({ hasText: 'Competition won' }).count(),
    0,
  );
  await page.reload();
  await page.waitForLoadState('networkidle');
  assert.equal(
    await page.locator('.achievement-toast').filter({ hasText: 'Competition won' }).count(),
    0,
  );
  await page.goto('http://localhost:4200/app/competitions');
  await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
  await shot(page, 'refined-competitions-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'refined-competitions-mobile-light');
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    true,
  );
  await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
  await shot(page, 'refined-competitions-mobile-dark');
  await page.getByRole('button', { name: /^Notifications, / }).click();
  await shot(page, 'refined-notification-mobile');
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  return {
    status: 'PASS',
    checks: [
      'direct email/code and toast feedback',
      'named cancellation/old action invalidation',
      'unchanged polling DOM/draft stability',
      'single-submit race/challenge creation',
      'top drawer actions',
      'server-ranked comparative scores',
      'creator leaving with remaining participants',
      'legitimate task action / multiple victory toasts',
      'no duplicate victory after polling/reload',
      'dark/light responsive layouts',
    ],
    apiRequests: requests.length,
  };
}
module.exports = { run };
