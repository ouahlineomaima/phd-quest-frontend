// Owned demo authentication/reads. Profile, session and timer changes are intercepted fixtures.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-10');
async function main() {
  const config = configuration(),
    mongo = await new MongoClient(URI).connect();
  const { db } = await ownedDatabase(mongo, config);
  const identityBefore = await db.collection('auth_identities').find({}).toArray();
  const accountBefore = await db
    .collection('auth_users')
    .findOne({ emailNormalized: config.email });
  const workspaceBefore = await db.collection('workspaces').find({}).toArray();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  page.setDefaultTimeout(15000);
  await context.addInitScript(() => {
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          globalThis.__copiedPrompt = text;
        },
      },
    });
  });
  const checks = [],
    errors = [],
    writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let displayName,
    workspaceName,
    sessions,
    failName = false,
    eligibility = null,
    active = null;
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      endpoint = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (
      request.method() === 'POST' &&
      ['/api/auth/profile', '/api/auth/workspace'].includes(endpoint)
    ) {
      const body = request.postDataJSON();
      writes.push(endpoint);
      if (failName) {
        failName = false;
        return route.fulfill({
          status: 409,
          json: { code: 'CONFLICT', message: 'Synthetic concurrent edit' },
        });
      }
      if (endpoint.endsWith('/profile')) {
        assert.equal(body.expectedDisplayName, displayName);
        displayName = body.displayName;
      } else {
        assert.equal(body.expectedName, workspaceName);
        workspaceName = body.name;
      }
      return route.fulfill({ status: 200, json: {} });
    }
    if (request.method() === 'POST' && /\/api\/auth\/sessions\/[^/]+\/revoke$/.test(endpoint)) {
      const id = endpoint.split('/')[4];
      assert.ok(sessions.some((s) => s.id === id && !s.current));
      sessions = sessions.filter((s) => s.id !== id);
      writes.push(endpoint);
      return route.fulfill({ status: 200, json: { revoked: true } });
    }
    if (request.method() === 'POST' && endpoint === '/api/auth/reauthenticate')
      return route.fulfill({ status: 200, json: { reauthenticated: true } });
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
      !['/api/auth/flow', '/api/auth/login', '/api/auth/logout'].includes(endpoint)
    )
      throw Error('Unexpected mutation blocked: ' + endpoint);
    if (
      request.method() === 'GET' &&
      [
        '/api/auth/me',
        '/api/workspaces/current',
        '/api/auth/sessions',
        '/api/research/initialization',
        '/api/focus-sessions/current',
        '/api/gamification/summary',
      ].includes(endpoint)
    ) {
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      let json = await response.json();
      if (endpoint === '/api/auth/me') {
        displayName ??= json.user.displayName;
        json.user.displayName = displayName;
      }
      if (endpoint === '/api/workspaces/current') {
        workspaceName ??= json.name;
        json.name = workspaceName;
      }
      if (endpoint === '/api/auth/sessions') {
        sessions ??= [
          json.find((s) => s.current),
          ...Array.from({ length: 11 }, (_, i) => ({
            id: randomBytes(12).toString('hex'),
            current: false,
            createdAt: new Date(Date.now() - 86400000 * (i + 1)).toISOString(),
            lastActivityAt: new Date(Date.now() - 60000 * (i + 1)).toISOString(),
            idleExpiresAt: new Date(Date.now() + 86400000).toISOString(),
            absoluteExpiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          })),
        ].filter(Boolean);
        json = [...sessions].reverse();
      }
      if (endpoint === '/api/research/initialization' && eligibility !== null)
        json = { ...json, state: 'empty', canInitialize: eligibility };
      if (endpoint === '/api/focus-sessions/current') json = active;
      if (endpoint === '/api/gamification/summary')
        json = { ...json, currentStreak: 1, longestStreak: 1 };
      return route.fulfill({ response, json });
    }
    return route.continue();
  });
  const get = async (endpoint) => {
    const r = await context.request.get(origin + '/api/' + endpoint);
    assert.ok(r.ok());
    return r.json();
  };
  const capture = async (name) => {
    fs.mkdirSync(output, { recursive: true });
    await page.evaluate(() =>
      globalThis.document.querySelector('#main-content')?.scrollTo({ top: 0, behavior: 'instant' }),
    );
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
  };
  const theme = async (dark) => {
    const button = page.getByRole('switch', { name: 'Dark theme', exact: true });
    if ((await button.getAttribute('aria-checked')) !== String(dark)) await button.click();
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data;
    await page.goto(origin + '/app/account');
    await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Streak: 1 day. Show details', exact: true }).waitFor();
    const editor = page.locator('dialog[open]');
    await page.getByRole('button', { name: 'Edit display name', exact: true }).click();
    await editor.getByLabel('Display name', { exact: false }).fill('Review researcher');
    await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    await page.reload();
    await page.getByRole('button', { name: 'Edit workspace name', exact: true }).click();
    await editor.getByLabel('Workspace name', { exact: false }).fill('Coherent UX research lab');
    await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    await page.reload();
    await page.locator('pq-account').getByText('Review researcher', { exact: true }).waitFor();
    await page.getByText('Coherent UX research lab', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Edit display name', exact: true }).click();
    await editor.getByLabel('Display name', { exact: false }).fill('Retained draft');
    failName = true;
    await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
    await editor.getByRole('alert').waitFor();
    assert.equal(
      await editor.getByLabel('Display name', { exact: false }).inputValue(),
      'Retained draft',
    );
    page.once('dialog', (dialog) => dialog.dismiss());
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.ok(await editor.isVisible());
    page.once('dialog', (dialog) => dialog.accept());
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    checks.push(
      'Focused name editors save/reload fixture state, retain conflict drafts and protect dirty cancellation; real persistence verified by backend integration',
    );
    await page.getByRole('button', { name: 'Go to page 3', exact: true }).click();
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('pq-account .session').length === 2,
    );
    await page.getByRole('button', { name: 'Revoke session', exact: true }).click();
    await editor.getByRole('button', { name: 'Revoke session', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    await page.getByText('Page 2 of 2', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Sign out this session', exact: true }).click();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Sign out everywhere', exact: true }).click();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    checks.push(
      'Current session remains first, five other rows per page, contextual revoke confirmation and page clamping; sign-out confirmations cancel safely',
    );
    await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
    assert.equal(
      await page.getByRole('menuitem', { name: 'Journey setup', exact: true }).count(),
      0,
    );
    await page.keyboard.press('Escape');
    await page.goto(origin + '/app/setup');
    await page.waitForURL('**/app/dashboard');
    eligibility = true;
    await page.goto(origin + '/app/account');
    await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Journey setup', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.goto(origin + '/app/setup');
    await page.getByRole('heading', { name: 'Your research journey', exact: true }).waitFor();
    eligibility = null;
    await page.goto(origin + '/app/settings');
    await page.getByRole('heading', { name: 'Backup & recovery', exact: true }).first().waitFor();
    checks.push(
      'Initialized setup entry hidden and direct access redirected; synthetic eligible empty state permits setup without writes; Settings remains available',
    );
    await page.goto(origin + '/app/help');
    await page.getByRole('heading', { name: 'Welcome to PhD Quest', exact: true }).waitFor();
    await page
      .getByRole('searchbox', { name: 'Search Help and Guide', exact: true })
      .fill('5-minute');
    await page.locator('#focus-guide').waitFor({ state: 'visible' });
    await page
      .getByRole('searchbox', { name: 'Search Help and Guide', exact: true })
      .fill('zzzxnoresult');
    await page.getByRole('heading', { name: 'No matching help', exact: true }).waitFor();
    await page.getByRole('searchbox', { name: 'Search Help and Guide', exact: true }).fill('');
    await page
      .getByRole('navigation', { name: 'Help sections', exact: true })
      .getByRole('button', { name: 'Account & sessions', exact: true })
      .click();
    const summary = page.locator('#account-guide > details > summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#account-guide > details').getAttribute('open'), null);
    await page.keyboard.press('Enter');
    await page.goto(origin + '/app/help#prompt-weekly-json');
    await page
      .getByRole('button', { name: 'Copy Generate my weekly plan JSON', exact: true })
      .click();
    assert.match(
      await page.evaluate(() => globalThis.__copiedPrompt),
      /separate suggested goal-to-task mapping/,
    );
    checks.push(
      'Literal help search/results/empty state, section navigation, keyboard disclosures, prompt deep links and full copy work',
    );
    for (const dark of [true, false]) {
      await theme(dark);
      for (const size of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(size);
        await page.goto(origin + '/app/account');
        await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
        await capture(`account-${size.width}-${dark ? 'dark' : 'light'}`);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
        );
        await page.goto(origin + '/app/help#focus-guide');
        await page.locator('#focus-guide').waitFor({ state: 'visible' });
        await capture(`help-${size.width}-${dark ? 'dark' : 'light'}`);
        if (size.width === 390)
          assert.equal(
            await page.getByRole('combobox', { name: 'Help topic', exact: true }).inputValue(),
            'focus-guide',
          );
      }
    }
    const stamp = new Date().toISOString();
    active = {
      sessionId: randomUUID(),
      kind: 'focus',
      state: 'paused',
      mode: 'stopwatch',
      targetSeconds: null,
      startedAt: stamp,
      endedAt: null,
      confirmedMilliseconds: 3600000000,
      elapsedMilliseconds: 3600000000,
      focusedSeconds: 3600000,
      taskRef: null,
      taskTitle: null,
      timerPolicy: 'manual',
      editVersion: randomUUID(),
      serverNow: stamp,
      recovered: false,
      ownerToken: null,
      heartbeatSequence: 0,
      leaseUntil: null,
      activityUntil: null,
    };
    for (const size of [
      { width: 1280, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto(origin + '/app/focus');
      await page.getByRole('button', { name: 'Resume Focus', exact: true }).waitFor();
      const dial = page.locator('pq-focus pq-timer-dial'),
        digits = dial.locator('strong');
      const box = await dial.boundingBox(),
        text = await digits.boundingBox(),
        controls = await page.locator('pq-focus .timer-actions').boundingBox();
      assert.ok(
        text.x > box.x + box.width * 0.09 && text.x + text.width < box.x + box.width * 0.91,
        'Long timer digits stay inside circle',
      );
      assert.ok(controls.y >= box.y + box.height, 'Controls below dial');
      await capture(`timer-long-${size.width}`);
    }
    active = {
      ...active,
      confirmedMilliseconds: 1250,
      elapsedMilliseconds: 1250,
      mode: 'countdown',
      targetSeconds: 1500,
      break: {
        breakId: randomUUID(),
        policy: 'target',
        targetSeconds: 300,
        state: 'paused',
        startedAt: stamp,
        endedAt: null,
        confirmedMilliseconds: 60000,
        elapsedMilliseconds: 60000,
        intervalStartedAt: null,
        lastChangedAt: stamp,
        needsFinalization: false,
      },
    };
    await page.goto(origin + '/app/focus');
    await page.getByRole('button', { name: 'Resume break', exact: true }).waitFor();
    assert.ok(await page.locator('pq-focus pq-icon[name="coffee"]').count());
    await capture('break-mobile');
    active = null;
    checks.push(
      'Both themes desktop/mobile, accessible compact controls, 1000-hour digits within enlarged circle, controls below circle and coffee break icons',
    );
    assert.deepEqual((await get('backup/export')).data, before);
    assert.deepEqual(await db.collection('auth_identities').find({}).toArray(), identityBefore);
    assert.deepEqual(await db.collection('workspaces').find({}).toArray(), workspaceBefore);
    const after = await db.collection('auth_users').findOne({ _id: accountBefore._id });
    for (const field of [
      'displayName',
      'emailNormalized',
      'credentialVersion',
      'status',
      'emailVerifiedAt',
    ])
      assert.deepEqual(after[field], accountBefore[field]);
    assert.deepEqual(errors, []);
    checks.push(
      'Stored demo research, credentials, profile names and workspace ownership unchanged; no browser errors',
    );
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify({ pass: checks.length, checks, interceptedWrites: writes.length }, null, 2),
    );
    const csrf = await get('auth/csrf');
    await context.request.post(origin + '/api/auth/logout', {
      data: {},
      headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
    });
    console.log(JSON.stringify({ pass: checks.length, checks, screenshots: output }));
  } catch (error) {
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await browser.close();
    await mongo.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
