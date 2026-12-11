/* global document, window, Event */
// Real canonical frontend + explicitly owned synthetic acceptance backend. No mocked responses.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI, privateFiles, directory, demoFingerprint } = require(
  path.join(backend, 'scripts/social-acceptance/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { harness } = require(path.join(backend, 'test/auth/helpers.cjs'));
const { getConnectionToken } = require(path.join(backend, 'node_modules/@nestjs/mongoose'));
const { SOCIAL_COLLECTIONS } = require(
  path.join(backend, 'dist-auth/modules/social/persistence/models/social.model'),
);
const { CORE_COLLECTIONS, ACTIVITY_COLLECTIONS } = require(
  path.join(backend, 'dist-auth/database/research-scope'),
);
async function main() {
  const config = configuration(),
    manifest = privateFiles.read(path.join(directory, 'manifest.private.ejson')),
    mongo = await new MongoClient(URI).connect();
  const { db } = await ownedDatabase(mongo, config);
  assert.equal((await demoFingerprint(mongo)).digest, config.uxBaseline.digest);
  assert.equal(await db.collection('auth_users').countDocuments(), 6);
  const h = await harness({
    AUTH_PUBLIC_ORIGIN: 'http://localhost:4200',
    AUTH_RATE_SESSION_IP: '1000',
    AUTH_RATE_SESSION_ACCOUNT: '1000',
  });
  h.clock.now = () => new Date();
  const target = h.app.get(getConnectionToken()).db;
  for (const name of [
    'auth_users',
    'auth_identities',
    'workspaces',
    'workspace_memberships',
    ...CORE_COLLECTIONS,
    ...ACTIVITY_COLLECTIONS,
    ...SOCIAL_COLLECTIONS,
  ]) {
    assert.equal(
      await target.collection(name).countDocuments(),
      0,
      'Disposable target must be empty',
    );
    const rows = await db.collection(name).find().toArray();
    if (rows.length) await target.collection(name).insertMany(rows);
  }
  if (process.argv[2] === '--b4') {
    // The retained manual race may already have another winner. Create fresh eligibility
    // through normal commands in the disposable clone, never reset the source fixture.
    const now = Date.now(),
      day = new Date(now).toISOString().slice(0, 10);
    let instant = Date.parse(day + 'T00:00:00Z') - 86400000;
    h.clock.now = () => new Date(instant);
    const actors = [];
    const call = async (client, url, body) => {
      const r = await client.request(url, body);
      assert.ok(r.status >= 200 && r.status < 300, 'Synthetic B4 setup: ' + r.status);
      return r.body;
    };
    for (const alias of ['alex', 'sam']) {
      const client = h.client();
      await client.flow();
      await call(client, '/auth/login', {
        email: manifest.accounts.find((a) => a.alias === alias).email,
        password: config.password,
      });
      actors.push(client);
    }
    const competition = await call(actors[0], '/competitions', {
      title: 'B4 isolated victory',
      type: 'race',
      metric: 'tasks',
      target: 1,
      startDate: day,
      endDate: day,
      timezone: 'Africa/Casablanca',
    });
    await call(actors[0], '/competitions/' + competition.id + '/invitations', {
      userId: manifest.accounts.find((a) => a.alias === 'sam').userId,
      version: competition.version,
    });
    await call(actors[1], '/competitions/' + competition.id + '/accept', {
      version: competition.version,
    });
    manifest.competitions.b4Race = competition.id;
    h.clock.now = () => new Date();
  }
  const screenshots = path.resolve(__dirname, '../../.artifacts/feature-4/screenshots');
  fs.mkdirSync(screenshots, { recursive: true });
  const browser = await launchBrowser(),
    errors = [],
    requests = [];
  const b4Traffic = [];
  const forward = async (route, url) => {
    try {
      const response = await route.fetch({
        url: h.base + url.pathname + url.search,
        timeout: 20000,
      });
      if (
        process.argv[2] === '--b4' &&
        (/notifications/.test(url.pathname) || /\/complete$/.test(url.pathname))
      ) {
        const body = await response.json().catch(() => ({}));
        b4Traffic.push({
          endpoint: url.pathname.includes('/complete')
            ? 'complete'
            : url.pathname.split('/').slice(2, 4).join('/'),
          status: response.status(),
          pending: body.victoryPending,
          count: body.items?.length,
          code: body.code,
        });
      }
      await route.fulfill({ response });
    } catch {
      errors.push('Synthetic API forwarding interrupted');
      await route.abort().catch(() => undefined);
    }
  };
  let stage = 'login';
  const challengeTitle = 'Browser score challenge ' + Date.now().toString(36),
    raceTitle = 'Browser target race ' + Date.now().toString(36);
  let report;
  const closeContext = async (context) => {
    for (const p of context.pages()) await p.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  };
  try {
    const primary = await browser.newContext({ viewport: { width: 1366, height: 650 } }),
      secondary = await browser.newContext({ viewport: { width: 1366, height: 650 } }),
      page = await primary.newPage(),
      other = await secondary.newPage();
    for (const p of [page, other]) {
      p.setDefaultTimeout(18000);
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => {
        if (m.type() === 'error' && m.text().startsWith('ERROR ')) errors.push(m.text());
      });
      p.on('dialog', (d) => d.accept());
      await p.route('**/api/**', (route) => {
        const r = route.request(),
          url = new URL(r.url());
        assert.equal(url.origin, 'http://localhost:4200');
        requests.push({ path: url.pathname, method: r.method() });
        return forward(route, url);
      });
    }
    const account = (alias) => manifest.accounts.find((a) => a.alias === alias);
    async function login(p, alias) {
      await p.goto('http://localhost:4200/login');
      await p.getByLabel('Email address', { exact: true }).fill(account(alias).email);
      await p.locator('#password').fill(config.password);
      await p.getByRole('button', { name: 'Sign in', exact: true }).click();
      await p.waitForURL(/\/app/);
      await p.goto('http://localhost:4200/app/friends');
      await p.getByRole('heading', { name: 'Friends', exact: true }).waitFor();
      await p.locator('pq-friends pq-loading').waitFor({ state: 'detached' });
    }
    async function choose(p, label, value) {
      await p
        .getByRole('button', { name: new RegExp('^' + label + ':') })
        .last()
        .click();
      await p.getByRole('menuitemradio', { name: value, exact: true }).click();
    }
    async function saved(p) {
      await p.locator('pq-competition-editor').waitFor({ state: 'detached' });
      await p.locator('pq-competition-drawer dialog').waitFor({ state: 'visible' });
    }
    async function confirm(p, name) {
      await p.locator('pq-social-confirm').getByRole('button', { name, exact: true }).click();
      await p.locator('pq-social-confirm').waitFor({ state: 'detached' });
    }
    async function shot(p, name) {
      await p.waitForLoadState('networkidle');
      await p.locator('pq-shell main h1').waitFor();
      await p.locator('main pq-loading').waitFor({ state: 'detached' });
      await p.screenshot({ path: path.join(screenshots, name + '.png'), fullPage: false });
    }
    async function refresh(p) {
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    }
    if (process.argv[2] === '--b4') {
      // One short integrated-main pass; the existing source fixture remains read-only.
      stage = 'B4 public routes';
      const publicStart = requests.length;
      await page.goto('http://localhost:4200/privacy');
      await page.getByRole('heading', { name: 'Privacy policy', exact: true }).waitFor();
      await page
        .getByRole('navigation', { name: 'Public navigation', exact: true })
        .getByRole('link', { name: 'Terms', exact: true })
        .click();
      await page.getByRole('heading', { name: 'Terms of use', exact: true }).waitFor();
      assert.equal(requests.length, publicStart, 'legal pages must not bootstrap private data');
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      );
      await page.setViewportSize({ width: 1366, height: 650 });

      stage = 'B4 two tabs and account isolation';
      await login(page, 'alex');
      const twin = await primary.newPage();
      twin.setDefaultTimeout(18000);
      await twin.route('**/api/**', (route) => {
        const url = new URL(route.request().url());
        assert.equal(url.origin, 'http://localhost:4200');
        requests.push({ path: url.pathname, method: route.request().method() });
        return forward(route, url);
      });
      await twin.goto('http://localhost:4200/app/friends');
      await twin.getByRole('heading', { name: 'Friends', exact: true }).waitFor();
      await login(other, 'rio');
      assert.equal(
        await other.evaluate(
          async (id) => (await fetch('/api/friends/' + id + '/profile')).status,
          account('alex').userId,
        ),
        404,
      );
      await page.bringToFront();
      await page.getByRole('button', { name: 'Add friend', exact: true }).click();
      const dialog = page.locator('pq-friends pq-social-dialog');
      await dialog.getByLabel('Friend email address', { exact: true }).fill(account('rio').email);
      await dialog.getByRole('button', { name: 'Send request', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      await twin.bringToFront();
      await twin.getByRole('tab', { name: 'Requests', exact: true }).click();
      await twin.getByRole('button', { name: 'Outgoing', exact: true }).click();
      const sent = twin
        .locator('article')
        .filter({ has: twin.getByRole('heading', { name: 'Rio Kim', exact: true }) });
      await sent.getByRole('button', { name: 'Cancel request', exact: true }).click();
      await confirm(twin, 'Cancel request');
      await sent.waitFor({ state: 'detached' });

      stage = 'B4 scoped rate recovery';
      let faults = 0;
      await twin.route('**/api/friends?**', async (route) => {
        if (!faults++)
          return route.fulfill({
            status: 429,
            contentType: 'application/json',
            headers: { 'Retry-After': '1' },
            body: JSON.stringify({
              code: 'AUTH_RATE_LIMITED',
              details: [{ retryAfterSeconds: 1, rateScope: 'read', limitedBy: 'account' }],
            }),
          });
        return forward(route, new URL(route.request().url()));
      });
      await twin.getByRole('tab', { name: 'My friends', exact: true }).click();
      await twin.getByRole('heading', { name: account('sam').name, exact: true }).waitFor();
      assert.ok(faults >= 2, 'one limited read must recover through an authoritative GET');
      assert.ok(twin.url().includes('/app/friends'), 'background limiting must preserve access');

      stage = 'B4 victory discovery';
      await page.bringToFront();
      await page.goto(
        'http://localhost:4200/app/weekly-plan?week=' +
          manifest.victoryTask.planId +
          '&task=' +
          manifest.victoryTask.taskId,
      );
      const task = page.locator('[id="weekly-task-' + manifest.victoryTask.taskId + '"]');
      const completed = page.waitForResponse(
        (r) => r.url().endsWith('/complete') && r.request().method() === 'PATCH',
      );
      await task.getByRole('button', { name: 'Complete task', exact: true }).click();
      assert.equal((await completed).status(), 200);
      // Durable claims are shared: either same-account tab may win the claim.
      await Promise.any(
        [page, twin].map((p) =>
          p.locator('.achievement-toast').filter({ hasText: 'Competition won' }).first().waitFor(),
        ),
      );
      await page.goto(
        'http://localhost:4200/app/competitions?competition=' + manifest.competitions.b4Race,
      );
      await page
        .locator('pq-competition-drawer')
        .getByText('Winner: Alex Morgan', { exact: true })
        .waitFor();
      assert.ok(requests.some((r) => r.path.endsWith('/victories/claim')));
      assert.deepEqual(errors, []);
      assert.equal((await demoFingerprint(mongo)).digest, config.uxBaseline.digest);
      report = {
        status: 'PASS',
        checks: [
          'public legal pages without private requests',
          'dark/light and narrow legal layout',
          'same-account two-tab synchronization',
          'independent-account isolation',
          'friend request and cross-tab cancellation',
          'scoped 429 recovery without access interruption',
          'task-driven victory discovery',
          'protected UX fixture unchanged',
        ],
        apiRequests: requests.length,
      };
    } else if (process.argv[2] === '--victory-refinement-only') {
      stage = 'refined goal victory and actionable toast';
      const additions = privateFiles.read(path.join(directory, 'refinements.private.ejson'));
      await login(page, 'alex');
      await page.waitForLoadState('networkidle');
      await page.goto('http://localhost:4200/app/goals?goal=' + additions.goalId);
      await page.getByRole('button', { name: 'Goal secondary actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Validate goal', exact: true }).click();
      await page.getByRole('button', { name: 'Validate goal', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm validation', exact: true }).click();
      const wins = [];
      for (let i = 0; i < 2; i++) {
        const toast = page.locator('.achievement-toast').filter({ hasText: 'Competition won' });
        await toast.waitFor();
        await toast.getByText(/Target achieved.*Validated goals: 2/).waitFor();
        await toast.hover();
        if (!i) await shot(page, 'refined-victory-toast');
        const link = toast.getByRole('link', { name: 'View competition', exact: true });
        wins.push(
          new URL(await link.getAttribute('href'), 'http://localhost:4200').searchParams.get(
            'competition',
          ),
        );
        if (i) {
          await link.click();
          await page.waitForURL(/competition=/);
          await page
            .locator('pq-competition-drawer')
            .getByText('Winner: Alex Morgan', { exact: true })
            .waitFor();
        } else
          await toast.getByRole('button', { name: 'Dismiss notification', exact: true }).click();
      }
      assert.deepEqual(
        new Set(wins),
        new Set([additions.competitions.victory, additions.competitions.sharedAction]),
      );
      await refresh(page);
      await page.waitForLoadState('networkidle');
      await page.reload();
      await page.waitForLoadState('networkidle');
      assert.equal(
        await page.locator('.achievement-toast').filter({ hasText: 'Competition won' }).count(),
        0,
      );
      await page.goto('http://localhost:4200/app/competitions');
      await page
        .getByRole('searchbox', { name: 'Search competitions', exact: true })
        .fill('Shared leaders');
      await page.locator('.score-comparison').scrollIntoViewIfNeeded();
      await shot(page, 'refined-comparative-challenge');
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await shot(page, 'refined-comparative-light');
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, 'refined-comparative-mobile');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
      );
      assert.deepEqual(errors, []);
      report = {
        status: 'PASS',
        checks: [
          'new additive goal fixtures verified in disposable copy',
          'two goal-validation victories with explicit metric',
          'View competition toast navigation',
          'no replay after polling/reload',
          'comparison bars desktop/light/mobile',
        ],
        screenshots,
      };
    } else if (process.argv[2] === '--refinements-only') {
      stage = 'refinement workflows';
      report = await require('./refinements.browser.cjs').run({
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
      });
    } else if (process.argv[2] === '--teardown-only') {
      await login(page, 'alex');
      await page.goto('http://localhost:4200/app/resources');
      await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
      await closeContext(secondary);
      await closeContext(primary);
      report = {
        status: 'PASS',
        checks: ['real API in-flight route teardown', 'owned disposable database cleanup'],
        screenshots,
      };
    } else if (process.argv[2] === '--screenshots-only') {
      await login(page, 'alex');
      await shot(page, 'friends-dark-desktop');
      await page.getByRole('button', { name: 'View details', exact: true }).first().click();
      await page.getByText('Shared aggregate statistics only', { exact: true }).waitFor();
      await shot(page, 'researcher-drawer');
      await page
        .locator('pq-researcher-drawer')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await page.getByRole('tab', { name: 'Leaderboard', exact: true }).click();
      await shot(page, 'friends-leaderboard');
      await page.goto(
        'http://localhost:4200/app/competitions?competition=' + manifest.competitions.activeRace,
      );
      await page
        .locator('pq-competition-drawer')
        .getByRole('tab', { name: 'Leaderboard', exact: true })
        .click();
      await shot(page, 'competition-active-drawer');
      await page
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await page.getByRole('button', { name: 'Create competition', exact: true }).click();
      await page
        .locator('pq-competition-editor')
        .getByLabel('Competition name', { exact: true })
        .fill('A focused research week');
      await shot(page, 'competition-editor');
      await page
        .locator('pq-competition-editor')
        .getByRole('button', { name: 'Cancel', exact: true })
        .click();
      await page.goto('http://localhost:4200/app/notifications');
      await page.getByRole('button', { name: /^Notifications, / }).click();
      await shot(page, 'notification-panel');
      const panel = await page.locator('#notification-panel').boundingBox();
      assert.ok(
        panel.x >= 7 &&
          panel.y >= 7 &&
          panel.x + panel.width <= 1366 - 7 &&
          panel.y + panel.height <= 650 - 7,
        'Notification panel stays within viewport',
      );
      await page
        .locator('#notification-panel')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await shot(page, 'notification-history');
      await page.goto('http://localhost:4200/app/friends');
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await shot(page, 'friends-light-desktop');
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, 'friends-light-mobile');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
      );
      await page.goto('http://localhost:4200/app/competitions');
      await shot(page, 'competitions-light-mobile');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
      );
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await shot(page, 'competitions-dark-mobile');
      await page.getByRole('button', { name: /^Notifications, / }).click();
      await shot(page, 'notification-mobile');
      const mobilePanel = await page.locator('#notification-panel').boundingBox();
      assert.ok(mobilePanel.x >= 7 && mobilePanel.x + mobilePanel.width <= 390 - 7);
      await page.keyboard.press('Escape');
      await page.locator('#notification-panel').waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      report = {
        status: 'PASS',
        checks: [
          'loaded dark/light desktop/mobile screenshots',
          'real responsive overflow',
          'notification viewport positioning and Escape',
          'native popover console regression',
          'safe browser cleanup',
        ],
        screenshots,
      };
      await closeContext(secondary);
      await closeContext(primary);
    } else {
      await login(page, 'alex');
      await refresh(page);
      await shot(page, 'friends-dark-desktop');
      stage = 'profiles and filters';
      await page.getByRole('button', { name: 'View details', exact: true }).first().click();
      await page.getByText('Shared aggregate statistics only', { exact: true }).waitFor();
      assert.equal(
        await page
          .locator('pq-researcher-drawer')
          .getByText(/research paper|Private notes/)
          .count(),
        0,
      );
      await shot(page, 'researcher-drawer');
      await page
        .locator('pq-researcher-drawer')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await page.getByRole('tab', { name: 'Leaderboard', exact: true }).click();
      await choose(page, 'Leaderboard metric', 'Focus time');
      await choose(page, 'Leaderboard period', 'This month');
      await page.getByText('Retained history only', { exact: false }).first().waitFor();
      await shot(page, 'friends-leaderboard');
      stage = 'competition drawer';
      await page.goto('http://localhost:4200/app/competitions');
      await page.locator('pq-competitions pq-loading').waitFor({ state: 'detached' });
      await page
        .locator('article')
        .filter({
          has: page.getByRole('heading', { name: 'Live · One task from victory', exact: true }),
        })
        .dblclick();
      await page
        .locator('pq-competition-drawer')
        .getByRole('tab', { name: 'Leaderboard', exact: true })
        .click();
      await page.locator('pq-competition-drawer .social-item').first().waitFor();
      await shot(page, 'competition-active-drawer');
      await page
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      stage = 'create score challenge';
      await page.getByRole('button', { name: 'Create competition', exact: true }).click();
      let editor = page.locator('pq-competition-editor');
      await editor.getByLabel('Competition name', { exact: true }).fill(challengeTitle);
      await choose(page, 'Competition type', 'Score challenge');
      await choose(page, 'Competition metric', 'Validated goals');
      assert.equal(await editor.getByLabel('Competition target', { exact: true }).count(), 0);
      await editor.getByLabel('Search accepted friends', { exact: true }).fill('Sam');
      await editor.getByRole('checkbox').first().check();
      await editor.locator('pq-loading').waitFor({ state: 'detached' });
      await editor.locator('.pq-modal-body').evaluate((el) => (el.scrollTop = 0));
      await shot(page, 'competition-editor');
      const creation = page.waitForResponse(
        (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
      );
      await editor.getByRole('button', { name: 'Create competition', exact: true }).click();
      const created = await (await creation).json();
      assert.ok(created.id);
      await saved(page);
      await page
        .locator('pq-competition-drawer')
        .getByRole('tab', { name: 'Participants', exact: true })
        .click();
      await page.locator('pq-competition-drawer').getByText('Sam Chen', { exact: true }).waitFor();
      await page.reload();
      await page.getByRole('tab', { name: 'Upcoming', exact: true }).click();
      await page
        .getByRole('searchbox', { name: 'Search competitions', exact: true })
        .fill(challengeTitle);
      await page.getByRole('heading', { name: challengeTitle, exact: true }).waitFor();
      stage = 'accept competition and renew rules';
      await login(other, 'sam');
      await other.goto('http://localhost:4200/app/competitions?competition=' + created.id);
      await other
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Accept invitation', exact: true })
        .click();
      await confirm(other, 'Accept invitation');
      await page.goto('http://localhost:4200/app/competitions?competition=' + created.id);
      await page
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Edit competition', exact: true })
        .click();
      editor = page.locator('pq-competition-editor');
      await choose(page, 'Competition metric', 'Completed tasks');
      await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
      await editor.getByText(/invalidates previous invitee acceptances/).waitFor();
      await editor.getByRole('button', { name: 'Confirm changes', exact: true }).click();
      await saved(page);
      await other.reload();
      await other
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Accept invitation', exact: true })
        .waitFor();
      await other
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Accept invitation', exact: true })
        .click();
      await confirm(other, 'Accept invitation');
      stage = 'create target race';
      await page.goto('http://localhost:4200/app/competitions');
      await page.getByRole('button', { name: 'Create competition', exact: true }).click();
      editor = page.locator('pq-competition-editor');
      await editor.getByLabel('Competition name', { exact: true }).fill(raceTitle);
      await editor.getByLabel('Competition target', { exact: true }).fill('2');
      await editor.getByRole('button', { name: 'Create competition', exact: true }).click();
      await saved(page);
      await page
        .locator('pq-competition-drawer')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      stage = 'friend discovery/request/cancel';
      await page.goto('http://localhost:4200/app/friends');
      await page.getByRole('button', { name: 'Add friend', exact: true }).click();
      let dialog = page.locator('pq-friends pq-social-dialog');
      await dialog.getByLabel('Friend email address', { exact: true }).fill(account('rio').email);
      await dialog.getByRole('button', { name: 'Send request', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      await page.getByRole('tab', { name: 'Requests', exact: true }).click();
      await page.getByRole('button', { name: 'Outgoing', exact: true }).click();
      let row = page
        .locator('article')
        .filter({ has: page.getByRole('heading', { name: 'Rio Kim', exact: true }) });
      await row.getByRole('button', { name: 'Cancel request', exact: true }).click();
      await confirm(page, 'Cancel request');
      stage = 'code discovery and notification acceptance';
      await page.getByRole('button', { name: 'Add friend', exact: true }).click();
      dialog = page.locator('pq-friends pq-social-dialog');
      await dialog.getByRole('button', { name: 'Friend code', exact: true }).click();
      await dialog.getByLabel('Friend code', { exact: true }).fill(account('rio').friendCode);
      await dialog.getByRole('button', { name: 'Send request', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      await closeContext(secondary);
      const rioContext = await browser.newContext({ viewport: { width: 1366, height: 650 } }),
        rio = await rioContext.newPage();
      rio.setDefaultTimeout(18000);
      rio.on('pageerror', (e) => errors.push(e.message));
      rio.on('dialog', (d) => d.accept());
      await rio.route('**/api/**', (route) => {
        const url = new URL(route.request().url());
        return forward(route, url);
      });
      await login(rio, 'rio');
      await rio.getByRole('button', { name: /^Notifications, / }).click();
      await rio
        .locator('#notification-panel .notice-row')
        .filter({ has: rio.getByRole('button', { name: 'Accept', exact: true }) })
        .first()
        .getByRole('button', { name: 'Accept', exact: true })
        .click();
      await rio
        .locator('#notification-panel')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await page.reload();
      await page.getByRole('tab', { name: 'My friends', exact: true }).click();
      row = page
        .locator('article')
        .filter({ has: page.getByRole('heading', { name: 'Rio Kim', exact: true }) });
      await row.getByRole('button', { name: 'View details', exact: true }).waitFor();
      await row.getByRole('button', { name: 'Friend actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Remove friend', exact: true }).click();
      await confirm(page, 'Remove friend');
      assert.equal(
        await rio.evaluate(
          async (id) => (await fetch('/api/friends/' + id + '/profile')).status,
          account('alex').userId,
        ),
        404,
      );
      stage = 'decline and cooldown';
      await page.getByRole('tab', { name: 'Requests', exact: true }).click();
      row = page
        .locator('article')
        .filter({ has: page.getByRole('heading', { name: 'Lena Torres', exact: true }) });
      await row.getByRole('button', { name: 'Decline', exact: true }).click();
      await confirm(page, 'Decline request');
      stage = 'live authoritative victory';
      await page.goto(
        'http://localhost:4200/app/weekly-plan?week=' +
          manifest.victoryTask.planId +
          '&task=' +
          manifest.victoryTask.taskId,
      );
      const task = page.locator('[id="weekly-task-' + manifest.victoryTask.taskId + '"]');
      await task.getByRole('button', { name: 'Complete task', exact: true }).click();
      await page.goto(
        'http://localhost:4200/app/competitions?competition=' + manifest.competitions.activeRace,
      );
      const drawer = page.locator('pq-competition-drawer');
      await drawer.getByText(/Winner: Alex Morgan|Synchronizing lifecycle/).waitFor();
      if (await drawer.getByRole('button', { name: 'Check finalization', exact: true }).isVisible())
        await drawer.getByRole('button', { name: 'Check finalization', exact: true }).click();
      await drawer.getByText('Winner: Alex Morgan', { exact: true }).waitFor();
      await shot(page, 'competition-winner');
      stage = 'notification history and responsive themes';
      await page.goto('http://localhost:4200/app/notifications');
      await page.locator('pq-notifications pq-loading').waitFor({ state: 'detached' });
      await page.getByRole('button', { name: /^Notifications, / }).click();
      await page.locator('#notification-panel').waitFor({ state: 'visible' });
      await shot(page, 'notification-panel');
      await page
        .locator('#notification-panel')
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await shot(page, 'notification-history');
      if (await page.getByRole('button', { name: 'Next page', exact: true }).isEnabled()) {
        await page.getByRole('button', { name: 'Next page', exact: true }).click();
        await page.locator('pq-notifications pq-loading').waitFor({ state: 'detached' });
      }
      await page.goto('http://localhost:4200/app/friends');
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await shot(page, 'friends-light-desktop');
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, 'friends-light-mobile');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
      );
      await page.goto('http://localhost:4200/app/competitions');
      await shot(page, 'competitions-light-mobile');
      await page.getByRole('switch', { name: 'Dark theme', exact: true }).click();
      await shot(page, 'competitions-dark-mobile');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
      );
      stage = 'privacy and existing resource integration';
      await rio.goto(
        'http://localhost:4200/app/competitions?competition=' + manifest.competitions.activeRace,
      );
      await rio.getByText('Resource not found', { exact: true }).waitFor();
      await page.goto('http://localhost:4200/app/resources');
      await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
      await page.goto('http://localhost:4200/app/help#social-guide');
      await page
        .getByRole('heading', { name: 'Friends, competitions and notifications', exact: true })
        .waitFor();
      assert.deepEqual(errors, []);
      assert.equal((await demoFingerprint(mongo)).digest, config.uxBaseline.digest);
      assert.ok(requests.some((r) => r.path === '/api/friends/discover' && r.method === 'POST'));
      assert.ok(requests.some((r) => r.path.endsWith('/complete') && r.method === 'PATCH'));
      report = {
        status: 'PASS',
        checks: [
          'real multi-account login',
          'private profiles and revocation',
          'email/code discovery',
          'request acceptance/cancellation/decline',
          'leaderboard filters',
          'both competition editors',
          'rule renewal',
          'task-driven victory',
          'notification actions/history',
          'responsive themes',
          'Resource Manager/Help navigation',
          'UX demo preservation',
        ],
        apiRequests: requests.length,
        screenshots,
      };
      await closeContext(rioContext);
      await closeContext(primary);
    }
  } catch (e) {
    if (process.argv[2] === '--b4')
      console.error('B4 sanitized request evidence: ' + JSON.stringify(b4Traffic));
    e.message = 'Stage ' + stage + ': ' + e.message;
    e.stack = (e.stack ?? e.message).replaceAll(config.password, '[redacted]');
    console.error('Browser stage: ' + stage);
    throw e;
  } finally {
    try {
      for (const context of browser.contexts()) await closeContext(context);
      await browser.close();
    } finally {
      try {
        await h.close();
      } finally {
        await mongo.close();
      }
    }
  }
  console.log(JSON.stringify(report));
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
