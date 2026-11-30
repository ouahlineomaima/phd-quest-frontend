const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

// Runs only inside auth.browser.cjs's owned UUID database and transient proxy.
module.exports = async function researchWorkflow({
  t,
  h,
  page,
  main,
  context,
  calls,
  provider,
  origin,
  password,
  email,
  suffix,
  screenshotDir,
  signIn,
  signOut,
}) {
  const ok = (r, status = 200) => {
    assert.equal(r.status, status, JSON.stringify(r.body));
    return r.body;
  };
  async function api(p, route, body, options = {}) {
    return p.evaluate(
      async ({ route, body, options }) => {
        const headers = {
          'Content-Type': 'application/json',
          'X-PhDQ-Auth': '1',
          ...options.headers,
        };
        if (body !== undefined) {
          const token = await (await fetch('/api/auth/csrf')).json();
          headers['X-CSRF-Token'] = token.csrfToken;
        }
        const response = await fetch('/api' + route, {
          method: options.method ?? (body === undefined ? 'GET' : 'POST'),
          headers,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        return { status: response.status, body: await response.json() };
      },
      { route, body, options },
    );
  }
  async function go(p, route) {
    await p.goto(origin + '/app/' + route);
    await p.locator('pq-shell main h1').waitFor();
    const labels = {
      setup: 'Journey setup',
      account: 'Account',
      dashboard: 'Dashboard',
      'weekly-plan': 'Weekly plan',
      goals: 'Goals',
      roadmap: 'Roadmap',
      skills: 'Research Skill Tree',
      'supervisor-meetings': 'Supervisor meetings',
      focus: 'Focus',
      achievements: 'Achievements',
      settings: 'Settings',
      help: 'Help & Guide',
    };
    const expected = route.startsWith('supervisor-meetings/')
      ? 'Meeting details'
      : labels[route.split('?')[0]];
    assert.equal(await p.locator('nav.breadcrumb strong').innerText(), expected);
  }
  async function synthetic(address, name) {
    const client = h.client();
    await client.flow();
    ok(
      await client.request('/auth/register', {
        email: address,
        displayName: name,
        password,
        passwordConfirmation: password,
      }),
      202,
    );
    const { tokenFrom } = require('../../../phd-quest-auth-stage-b/test/auth/helpers.cjs');
    ok(
      await client.request('/auth/email/verify', {
        token: tokenFrom(h.mail.messages.findLast((m) => m.to === address)),
      }),
    );
    return client;
  }
  const otherEmail = 'e-m2-b-' + suffix + '@example.test';
  await synthetic(otherEmail, 'Researcher B');
  const bContext = await context();
  t.after(() => bContext.close());
  const b = await bContext.newPage();
  let plan, goal, backup, timerA, timerB;
  await t.test(
    'first login requires an explicit choice; empty intent persists without research seeding',
    async () => {
      await signIn(page, email);
      await page.getByRole('heading', { name: 'Your research journey', exact: true }).waitFor();
      assert.equal(ok(await api(page, '/research/initialization')).state, 'not_requested');
      assert.equal(
        calls.filter((c) => c.method === 'POST' && c.path === '/api/research/initialization')
          .length,
        0,
      );
      for (const theme of ['dark', 'light']) {
        const visual = await context({
          viewport: { width: 1440, height: 1000 },
          reducedMotion: 'reduce',
        });
        try {
          await visual.addCookies(await main.cookies());
          await visual.addInitScript(
            (theme) => globalThis.localStorage.setItem('phd-quest-theme', theme),
            theme,
          );
          const p = await visual.newPage();
          await go(p, 'setup');
          await p.waitForLoadState('networkidle');
          assert.equal(
            await p.getByRole('button', { name: 'Use the default journey' }).isEnabled(),
            true,
          );
          await p.screenshot({
            path: path.join(screenshotDir, 'first-login-' + theme + '-1440.png'),
            fullPage: true,
          });
        } finally {
          await visual.close();
        }
      }
      await page.getByRole('button', { name: 'Continue without defaults' }).click();
      await page.waitForURL('**/app/dashboard');
      assert.equal(ok(await api(page, '/research/initialization')).state, 'empty');
      assert.deepEqual(ok(await api(page, '/roadmap')), []);
      await page.reload();
      await page.locator('pq-shell main h1').waitFor();
      assert.match(page.url(), /app\/dashboard/);
      await signOut(page);
      await signIn(page, email);
      assert.match(page.url(), /app\/dashboard/);
      await signIn(b, otherEmail);
      await b.getByRole('button', { name: 'Continue without defaults' }).click();
      await b.waitForURL('**/app/dashboard');
    },
  );
  await t.test(
    'later confirmed default initialization preserves custom work and every research route mounts',
    async () => {
      goal = ok(
        await api(page, '/goals', { title: 'A private research outcome', scope: 'research' }),
        201,
      );
      await go(page, 'setup');
      page.once('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'Use the default journey' }).click();
      await page.waitForURL('**/app/dashboard');
      assert.equal(ok(await api(page, '/research/initialization')).state, 'initialized');
      assert.ok(ok(await api(page, '/goals')).some((g) => g.id === goal.id));
      assert.equal(ok(await api(page, '/roadmap')).length, 13);
      for (const route of [
        'dashboard',
        'weekly-plan',
        'goals',
        'roadmap',
        'skills',
        'supervisor-meetings',
        'focus',
        'achievements',
        'settings',
        'help',
      ]) {
        await go(page, route);
        assert.ok((await page.locator('pq-shell main').innerText()).length > 30, route);
        assert.equal(await page.locator('pq-shell').count(), 1);
      }
      await go(page, 'goals');
      await page.getByRole('heading', { name: 'A private research outcome' }).waitFor();
      assert.deepEqual(ok(await api(b, '/goals')), []);
      assert.deepEqual(ok(await api(b, '/roadmap')), []);
    },
  );
  await t.test(
    'planning editor posts the original signed proof and task completion updates protected XP',
    async () => {
      await go(page, 'weekly-plan');
      await page.getByRole('button', { name: 'New Plan', exact: true }).click();
      await page.getByLabel('Choose a date in the week').fill('2026-11-29');
      await page.getByLabel('Plan title', { exact: true }).fill('Browser research week');
      await page.getByRole('button', { name: 'Review changes', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm planning changes' }).click();
      await page.locator('dialog.planning-dialog').waitFor({ state: 'hidden' });
      plan = ok(await api(page, '/weekly-plans')).find((p) => p.weekId === '2026-11-29');
      assert.ok(plan);
      const preview = ok(
        await api(page, '/weekly-plans/planning/preview', {
          kind: 'create-task',
          requestId: randomUUID(),
          date: '2026-11-30',
          task: {
            title: 'A linked research task',
            date: '2026-11-30',
            estimatedMinutes: 30,
            xpReward: 10,
          },
        }),
      );
      ok(
        await api(page, '/weekly-plans/planning/confirm', {
          command: preview.command,
          digest: preview.digest,
          revision: preview.revision,
        }),
        201,
      );
      plan = ok(await api(page, '/weekly-plans/' + plan.id));
      const task = plan.tasks[0];
      assert.ok(task);
      ok(
        await api(
          page,
          '/weekly-plans/' + plan.id + '/tasks/' + task.id + '/complete',
          {},
          { method: 'PATCH' },
        ),
      );
      const summary = ok(await api(page, '/gamification/summary'));
      assert.equal(summary.totalXp, 10);
      assert.equal(ok(await api(b, '/gamification/summary')).totalXp, 0);
      await go(page, 'weekly-plan');
      await page.getByText('A linked research task', { exact: true }).first().waitFor();
      assert.ok(calls.some((c) => c.path === '/api/weekly-plans/planning/confirm'));
    },
  );
  await t.test(
    'account profile, current/other sessions, recent reauthentication and explicit Google linking',
    async () => {
      const other = await context();
      try {
        const device = await other.newPage();
        await signIn(device, email);
        await go(page, 'account');
        await page.locator('pq-account').getByText(email, { exact: true }).waitFor();
        await page.getByText('Current browser session', { exact: true }).waitFor();
        await page.getByText('Other session', { exact: true }).waitFor();
        const authSession = await page.evaluate(
          () =>
            globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell')).auth.state()
              .sessionId,
        );
        await h.repo.sessions.updateOne(
          { _id: authSession },
          { $set: { reauthenticatedAt: new Date(h.clock.now() - 901000) } },
        );
        page.once('dialog', (d) => d.accept());
        await page.getByRole('button', { name: 'Revoke session', exact: true }).click();
        await page
          .locator('pq-account')
          .getByRole('alert')
          .filter({ hasText: 'Confirm your credentials again' })
          .waitFor();
        await page.getByLabel('Confirm current password').fill(password);
        await page.getByRole('button', { name: 'Confirm credentials', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Credentials confirmed' }).waitFor();
        page.once('dialog', (d) => d.accept());
        await page.getByRole('button', { name: 'Revoke session', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Session revoked' }).waitFor();
        await device.reload();
        await device.getByRole('heading', { name: 'Welcome back.' }).waitFor();
        await main.route(provider.issuer + '/authorize**', (route) => {
          const query = provider.authorize(route.request().url(), {
            sub: 'linked-' + suffix,
            email,
            email_verified: true,
            hd: 'example.test',
          });
          return route.fulfill({
            status: 302,
            headers: { location: origin + '/api/auth/google/callback?' + query },
            body: '',
          });
        });
        await page.getByRole('button', { name: 'Link Google account' }).click();
        await page
          .locator('.methods')
          .getByText('Google', { exact: true })
          .waitFor({ timeout: 30000 });
        assert.deepEqual(ok(await api(page, '/auth/me')).methods, ['google', 'password']);
        await main.unroute(provider.issuer + '/authorize**');
      } finally {
        await other.close();
      }
    },
  );
  await t.test(
    'independent authoritative timers continue through navigation/logout and discard explicitly by version',
    async () => {
      for (const p of [page, b]) {
        await go(p, 'focus');
        await p.getByLabel('Timer mode', { exact: true }).selectOption('stopwatch');
        await p.getByRole('button', { name: 'Start focus', exact: true }).click();
        await p.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      }
      timerA = ok(await api(page, '/focus-sessions/current'));
      timerB = ok(await api(b, '/focus-sessions/current'));
      assert.notEqual(timerA.sessionId, timerB.sessionId);
      await go(page, 'goals');
      await signOut(page);
      const session = h.repo.connection.collection('focus_sessions');
      const persisted = await session.findOne({ sessionId: timerA.sessionId });
      assert.equal(persisted.state, 'running');
      h.clock.advance(120000);
      await signIn(page, email);
      await go(page, 'focus');
      const recovered = ok(await api(page, '/focus-sessions/current'));
      assert.equal(recovered.sessionId, timerA.sessionId);
      assert.ok(
        recovered.elapsedMilliseconds >= 120000,
        'Authoritative elapsed time includes the signed-out interval',
      );
      await page.getByRole('button', { name: 'Pause', exact: true }).waitFor();
      const currentSession = await page.evaluate(
        () =>
          globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell')).auth.state()
            .sessionId,
      );
      await h.repo.sessions.updateOne(
        { _id: currentSession },
        { $set: { idleExpiresAt: new Date(h.clock.now() - 1) } },
      );
      await page.reload();
      await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
      assert.equal((await session.findOne({ sessionId: timerA.sessionId })).state, 'running');
      await signIn(page, email);
      await go(page, 'focus');
      assert.equal(ok(await api(page, '/focus-sessions/current')).sessionId, timerA.sessionId);
      page.once('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'Discard timer', exact: true }).click();
      await page.getByRole('button', { name: 'Start focus', exact: true }).waitFor();
      assert.equal(ok(await api(page, '/focus-sessions/current')), null);
      const discarded = await session.findOne({ sessionId: timerA.sessionId });
      assert.ok(discarded.discardedAt);
      assert.equal(
        (
          await api(
            page,
            '/focus-sessions/' + timerA.sessionId + '/apply-time',
            { confirm: true },
            { headers: { 'If-Match': JSON.stringify(discarded.editVersion) } },
          )
        ).status,
        409,
      );
      assert.equal(ok(await api(b, '/focus-sessions/current')).sessionId, timerB.sessionId);
      assert.ok(
        calls.some((c) => c.path.endsWith('/discard') && /^".+"$/.test(c.headers['if-match'])),
      );
    },
  );
  await t.test(
    'opaque backup preview is invalidated by an intervening UI mutation; stale version is not retried',
    async () => {
      backup = ok(await api(page, '/backup/export'));
      await go(page, 'settings');
      await page.getByLabel('Choose backup JSON').setInputFiles({
        name: 'owned-backup.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(backup)),
      });
      await page.getByLabel('Type REPLACE ALL DATA to confirm replacement').waitFor();
      // Use the actual private scoped API, so proof invalidation traverses production code.
      await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const backup = globalThis.ng.getComponent(
              globalThis.document.querySelector('pq-backup-panel'),
            );
            backup.http
              .post('/api/goals', { title: 'Intervening browser change', scope: 'research' })
              .subscribe({ next: resolve, error: reject });
          }),
      );
      await page.getByText('Validate selected backup again', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Replace data and restore' }).count(), 0);
      await page.getByRole('button', { name: 'Close', exact: true }).click();
      assert.equal(
        (
          await api(
            b,
            '/focus-sessions/' + timerB.sessionId + '/discard',
            {},
            { headers: { 'If-Match': JSON.stringify(randomUUID()) } },
          )
        ).status,
        409,
      );
      assert.ok(
        ok(await api(page, '/goals')).some((g) => g.title === 'A private research outcome'),
      );
    },
  );
  await t.test(
    'backup setup restores intent and clears obsolete root/checkpoint IDs before refetch',
    async () => {
      await go(page, 'setup');
      await page.getByRole('button', { name: 'Choose a backup', exact: true }).click();
      const oldGoal = goal.id;
      await page.getByLabel('Choose backup JSON').setInputFiles({
        name: 'owned-backup.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(backup)),
      });
      await page
        .getByLabel('Type REPLACE ALL DATA to confirm replacement')
        .fill('REPLACE ALL DATA');
      await page.getByRole('button', { name: 'Replace data and restore' }).click();
      await page.waitForURL('**/app/dashboard');
      await page.locator('pq-shell main h1').waitFor();
      assert.equal(ok(await api(page, '/research/initialization')).state, 'restored');
      const goals = ok(await api(page, '/goals'));
      goal = goals.find((g) => g.title === 'A private research outcome');
      assert.ok(goal);
      assert.notEqual(goal.id, oldGoal);
      await go(page, 'setup');
      assert.equal(
        await page.getByRole('button', { name: 'Use the default journey' }).isDisabled(),
        true,
      );
      await page.getByRole('button', { name: 'Continue without defaults' }).click();
      await page.waitForURL('**/app/dashboard');
      assert.equal(ok(await api(page, '/research/initialization')).state, 'restored');
      assert.deepEqual(ok(await api(b, '/goals')), []);
    },
  );
  await t.test(
    'delayed A response, draft, notifications and retained mutation service cannot publish or write after B login',
    async () => {
      await go(page, 'goals');
      await page.getByRole('heading', { name: 'A private research outcome' }).waitFor();
      await page.evaluate(() => {
        const shell = globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell'));
        const goals = globalThis.ng.getComponent(globalThis.document.querySelector('pq-goals'));
        globalThis.__oldResearch = {
          api: goals.api,
          auth: shell.auth,
          planning: shell.planning,
          scope: shell.scope,
        };
      });
      let release, entered;
      const gate = new Promise((r) => (release = r)),
        waiting = new Promise((r) => (entered = r));
      const releaseOnFailure = setTimeout(() => release(), 10000);
      await main.route('**/api/goals', async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch();
        entered();
        await gate;
        try {
          await route.fulfill({ response });
        } catch {
          /* Request was canceled by the generation boundary. */
        }
      });
      await page.evaluate(() =>
        globalThis.ng.getComponent(globalThis.document.querySelector('pq-goals')).load(),
      );
      await waiting;
      await page.getByRole('button', { name: 'New goal', exact: true }).click();
      await page.locator('dialog.planning-dialog').waitFor({ state: 'visible' });
      await page.getByLabel('Goal title', { exact: true }).fill('A private unsaved draft');
      await page.evaluate(() => {
        const editor = globalThis.ng.getComponent(
          globalThis.document.querySelector('pq-planning-editor'),
        );
        globalThis.__oldResearch.editor = editor;
        globalThis.__oldResearch.toasts = editor.toasts;
        editor.toasts.show('A private draft notification', 'error');
      });
      await page.evaluate(
        ({ otherEmail, password }) => globalThis.__oldResearch.auth.login(otherEmail, password),
        { otherEmail, password },
      );
      release();
      clearTimeout(releaseOnFailure);
      await main.unroute('**/api/goals');
      await page.locator('pq-shell main h1').waitFor();
      await page.getByRole('heading', { name: 'Space for your next goal' }).waitFor();
      assert.equal(await page.locator('dialog[open]').count(), 0);
      assert.equal(await page.getByText('A private research outcome', { exact: true }).count(), 0);
      const oldResult = await page.evaluate(
        () =>
          new Promise((resolve) =>
            globalThis.__oldResearch.api
              .change('POST', 'goals', { title: 'Forbidden retained callback', scope: 'research' })
              .subscribe({
                next: () => resolve('wrote'),
                error: () => resolve('blocked'),
                complete: () => resolve('canceled'),
              }),
          ),
      );
      assert.equal(oldResult, 'blocked');
      assert.deepEqual(ok(await api(page, '/goals')), []);
      assert.equal(await page.evaluate(() => globalThis.__oldResearch.planning.request()), null);
      assert.equal(await page.evaluate(() => globalThis.__oldResearch.editor.goal().title), '');
      await page.evaluate(() =>
        globalThis.__oldResearch.toasts.show('Late private A feedback', 'error'),
      );
      assert.equal(
        await page.getByText('A private draft notification', { exact: true }).count(),
        0,
      );
      assert.equal(await page.getByText('Late private A feedback', { exact: true }).count(), 0);
      await signOut(page);
      await signIn(page, email);
    },
  );
  await t.test(
    'cross-tab logout/account changes synchronously hide old private DOM and settle to the new account',
    async () => {
      const tab = await main.newPage();
      try {
        await go(tab, 'goals');
        await tab.getByRole('heading', { name: 'A private research outcome' }).waitFor();
        await signOut(page);
        await tab.getByRole('heading', { name: 'Welcome back.' }).waitFor();
        assert.equal(await tab.locator('pq-shell').count(), 0);
        await signIn(page, otherEmail);
        await tab.waitForURL('**/app/**');
        await tab.locator('pq-shell main h1').waitFor();
        await go(tab, 'goals');
        assert.equal(await tab.getByText('A private research outcome', { exact: true }).count(), 0);
        assert.deepEqual(ok(await api(tab, '/goals')), []);
        await signOut(page);
        await signIn(page, email);
      } finally {
        await tab.close();
      }
    },
  );
  await t.test(
    'BFCache lifecycle hides private content before suspension and revalidates ordered bootstrap on return',
    async () => {
      await go(page, 'goals');
      const before = calls.filter((c) => c.path === '/api/auth/me').length;
      await page.evaluate(() =>
        globalThis.dispatchEvent(
          new globalThis.PageTransitionEvent('pagehide', { persisted: true }),
        ),
      );
      assert.equal(await page.locator('pq-shell').isVisible(), false);
      await page.evaluate(() =>
        globalThis.dispatchEvent(
          new globalThis.PageTransitionEvent('pageshow', { persisted: true }),
        ),
      );
      await page.locator('pq-shell main h1').waitFor();
      assert.ok(calls.filter((c) => c.path === '/api/auth/me').length > before);
      await page.getByRole('heading', { name: 'A private research outcome' }).waitFor();
      // Finish bootstrap/reference reads before asking Chromium to admit this document.
      await page.waitForLoadState('networkidle');
      const cacheSession = await page.context().newCDPSession(page);
      const cacheMisses = [];
      await cacheSession.send('Page.enable');
      cacheSession.on('Page.backForwardCacheNotUsed', (event) => {
        cacheMisses.push(...event.notRestoredExplanations.map((item) => item.reason));
      });
      await page.evaluate(() => {
        globalThis.__cacheReturn = null;
        globalThis.addEventListener('pageshow', (event) => {
          globalThis.__cacheReturn = event.persisted;
        });
      });
      await page.goto('about:blank');
      await page.goBack({ waitUntil: 'commit' });
      await page.locator('pq-shell main h1').waitFor();
      await cacheSession.detach();
      assert.equal(
        await page.evaluate(() => globalThis.__cacheReturn),
        true,
        'Actual BFCache return must revalidate before presentation; non-admission reasons: ' +
          JSON.stringify(cacheMisses),
      );
    },
  );
  await t.test(
    'temporary network failure leaves auth recoverable and never replays a planning command',
    async () => {
      await go(page, 'weekly-plan');
      await page.getByRole('button', { name: 'New Plan', exact: true }).click();
      await page.getByLabel('Choose a date in the week').fill('2026-12-06');
      await page.getByLabel('Plan title', { exact: true }).fill('Do not replay');
      let attempts = 0;
      await main.route('**/api/weekly-plans/planning/preview', (route) => {
        attempts++;
        return route.abort('connectionfailed');
      });
      await page.getByRole('button', { name: 'Review changes', exact: true }).click();
      await page
        .getByRole('button', { name: 'Review changes', exact: true })
        .waitFor({ state: 'visible' });
      await page.waitForFunction(
        () =>
          !globalThis.ng
            .getComponent(globalThis.document.querySelector('pq-planning-editor'))
            .busy(),
      );
      await main.unroute('**/api/weekly-plans/planning/preview');
      await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('online')));
      assert.equal(attempts, 1);
      assert.equal(await page.locator('pq-shell').isVisible(), true);
      assert.equal(
        ok(await api(page, '/weekly-plans')).some((p) => p.title === 'Do not replay'),
        false,
      );
      page.once('dialog', (dialog) => dialog.accept());
      await page
        .locator('dialog.planning-dialog')
        .getByRole('button', { name: 'Cancel', exact: true })
        .first()
        .focus();
      await page.keyboard.press('Enter');
      await page.locator('dialog.planning-dialog').waitFor({ state: 'hidden' });
    },
  );
  await t.test(
    'direct Google signup creates one personal workspace and existing identity signs into the same account',
    async () => {
      const google = await context();
      try {
        await google.route(provider.issuer + '/authorize**', (route) => {
          const query = provider.authorize(route.request().url(), {
            sub: 'signup-' + suffix,
            email: 'signup-' + suffix + '@gmail.com',
            email_verified: true,
          });
          return route.fulfill({
            status: 302,
            headers: { location: origin + '/api/auth/google/callback?' + query },
            body: '',
          });
        });
        const g = await google.newPage();
        await g.goto(origin + '/register');
        await g.getByRole('button', { name: 'Sign up with Google', exact: true }).click();
        await g
          .getByRole('heading', { name: 'Your research journey', exact: true })
          .waitFor({ timeout: 30000 });
        const first = ok(await api(g, '/auth/me')),
          workspace = ok(await api(g, '/workspaces/current'));
        assert.deepEqual(first.methods, ['google']);
        await g.getByRole('button', { name: 'Continue without defaults' }).click();
        await g.waitForURL('**/app/dashboard');
        await signOut(g);
        await g.getByRole('button', { name: 'Continue with Google', exact: true }).click();
        await g.locator('pq-shell main h1').waitFor({ timeout: 30000 });
        assert.equal(ok(await api(g, '/auth/me')).user.id, first.user.id);
        assert.equal(ok(await api(g, '/workspaces/current')).id, workspace.id);
      } finally {
        await google.close();
      }
    },
  );
  for (const width of [1440, 390])
    for (const theme of ['dark', 'light'])
      await t.test(
        width + 'px ' + theme + ' setup/account/research screenshots, labels and overflow',
        async () => {
          const visual = await context({
            viewport: { width, height: 1000 },
            reducedMotion: 'reduce',
          });
          try {
            // Only this owned synthetic browser session is copied, never a real account.
            await visual.addCookies(await main.cookies());
            await visual.addInitScript(
              (theme) => globalThis.localStorage.setItem('phd-quest-theme', theme),
              theme,
            );
            const p = await visual.newPage();
            for (const route of ['setup', 'account', 'dashboard', 'skills']) {
              await go(p, route);
              await p.waitForLoadState('networkidle');
              const state = await p.evaluate(() => ({
                width: globalThis.innerWidth,
                scroll: globalThis.document.documentElement.scrollWidth,
                theme: globalThis.document.documentElement.dataset.theme,
              }));
              assert.equal(state.theme, theme);
              assert.ok(
                state.scroll <= state.width + 2,
                route + ' overflow ' + JSON.stringify(state),
              );
              assert.equal(await p.locator('main').count(), 1);
              assert.ok(await p.getByRole('button', { name: 'Open account menu' }).isVisible());
              await p.screenshot({
                path: path.join(screenshotDir, route + '-' + theme + '-' + width + '.png'),
                fullPage: true,
              });
              if (route === 'account') {
                await p
                  .getByRole('heading', { name: 'Connected Accounts', exact: true })
                  .scrollIntoViewIfNeeded();
                await p.screenshot({
                  path: path.join(screenshotDir, 'account-methods-' + theme + '-' + width + '.png'),
                  fullPage: true,
                });
              }
            }
          } finally {
            await visual.close();
          }
        },
      );
  await require('./research-editors-workflow.cjs')({
    t,
    h,
    page,
    b,
    origin,
    api,
    go,
    ok,
    screenshotDir,
  });
  await go(page, 'account');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Sign out of all sessions' }).click();
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
};
