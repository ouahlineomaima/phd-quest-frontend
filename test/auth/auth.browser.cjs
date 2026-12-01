const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { harness, tokenFrom } = require(path.join(backend, 'test/auth/helpers.cjs'));
const { mockOidc } = require(path.join(backend, 'test/auth/mock-oidc.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { MailpitEmail } = require(
  path.join(backend, 'dist-auth/modules/email/business/services/email-delivery'),
);
const testPort = Number(process.env.PHDQ_AUTH_BROWSER_PORT ?? 4301);
if (
  !Number.isInteger(testPort) ||
  testPort < 1024 ||
  testPort > 65535 ||
  [3000, 3100, 4200, 4300, 27017].includes(testPort)
)
  throw Error('Use an unoccupied isolated test frontend port, never an existing app port');
const origin = 'http://localhost:' + testPort;
const password = '  an exact research passphrase 🧪  ';
const nextPassword = '  an even better research passphrase 🧪  ';
const root = path.resolve(__dirname, '../..');
async function waitForFrontend(child) {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error('Owned Angular process exited before readiness');
    try {
      if ((await fetch(origin, { signal: globalThis.AbortSignal.timeout(1500) })).ok) return;
    } catch {
      /* Wait only for our owned process. */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error('Owned Angular process did not become ready');
}
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    const result = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    if (result.status !== 0 && child.exitCode === null)
      throw Error('Could not stop owned Angular process ' + child.pid);
  } else child.kill('SIGTERM');
  await new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', resolve);
  });
}
async function input(page, label, value) {
  await page.getByLabel(label, { exact: true }).fill(value);
}
async function signIn(page, email, secret = password) {
  await page.goto(origin + '/login');
  await input(page, 'Email address', email);
  await input(page, 'Password', secret);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('pq-shell main h1').waitFor();
}
async function signOut(page) {
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
}
test(
  'Stage E Mission 3: isolated providers and comprehensive authenticated research workflows',
  { timeout: 900000 },
  async (t) => {
    // Retain the user's 4300 runtime. Refuse an occupied test port; never stop unrelated processes.
    try {
      await fetch(origin, { signal: globalThis.AbortSignal.timeout(1000) });
      throw Error('Test frontend port is already in use');
    } catch (error) {
      if (error.message === 'Test frontend port is already in use') throw error;
    }
    const provider = await mockOidc();
    t.after(() => provider.close());
    const h = await harness({
      AUTH_PUBLIC_ORIGIN: origin,
      AUTH_ALLOWED_ORIGINS: origin,
      AUTH_GOOGLE_CLIENT_ID: 'mock-client',
      AUTH_GOOGLE_CLIENT_SECRET: 'mock-client-secret',
      AUTH_OIDC_TEST_ISSUER: provider.issuer,
      AUTH_RATE_FLOW_IP: '1000',
      AUTH_RATE_SESSION_IP: '1000',
      AUTH_RATE_SESSION_ACCOUNT: '1000',
    });
    t.after(() => h.close());
    t.beforeEach(async () => {
      // Each independent case gets fresh limiter fixtures in this owned UUID database.
      // Runtime limits and dedicated backend rate-limit assertions remain unchanged.
      assert.equal(h.env.APP_RUNTIME_MODE, 'auth-test');
      assert.match(h.repo.connection.name, /^phd_quest_auth_test_[a-f0-9]{32}$/);
      await h.repo.rates.deleteMany({});
    });
    // Allow deterministic elapsed-time advancement without future-dating portable exports.
    h.clock.advance(-120000);
    const previousNow = h.repo.connection.base.now;
    h.repo.connection.base.now = () => h.clock.now();
    t.after(() => {
      h.repo.connection.base.now = previousNow;
    });
    const delivery = new MailpitEmail({
      value: { smtpHost: '127.0.0.1', smtpPort: 1025, emailFrom: 'accounts@phd-quest.test' },
    });
    const originalSend = h.mail.send.bind(h.mail);
    h.mail.send = async (message) => {
      await originalSend(message);
      await delivery.send(message);
    };
    const suffix = randomUUID().replaceAll('-', '');
    const email = 'e-m1-' + suffix + '@example.test';
    const screenshotDir = path.join(
      root,
      'docs/architecture/feature-3.10/stage-e/mission-3/screenshots',
    );
    fs.mkdirSync(screenshotDir, { recursive: true });
    const log = fs.openSync(path.join(root, '.artifacts/e-m3-angular-browser.log'), 'w');
    const childEnvironment = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^(AUTH_|RESEND_|GOOGLE_)/.test(name)),
    );
    const child = spawn(
      process.execPath,
      [
        'node_modules/@angular/cli/bin/ng.js',
        'serve',
        '--host',
        'localhost',
        '--port',
        String(testPort),
        '--proxy-config',
        'proxy.auth.cjs',
      ],
      {
        cwd: root,
        // CI mode disables the local persistent cache shared with the retained dev server.
        env: {
          ...childEnvironment,
          PHDQ_AUTH_PROXY_TARGET: h.base,
          NG_CLI_ANALYTICS: 'false',
          NG_BUILD_MAX_WORKERS: '2',
          CI: '1',
        },
        stdio: ['ignore', log, log],
        windowsHide: true,
      },
    );
    t.after(async () => {
      await stop(child);
      fs.closeSync(log);
    });
    await waitForFrontend(child);
    const browser = await launchBrowser({ ignoreDefaultArgs: ['--disable-back-forward-cache'] });
    const browsers = { primaryChromium: browser.version() };
    t.after(() => browser.close());
    const calls = [];
    const headerReads = [];
    async function context(options = {}) {
      const context = await browser.newContext(options);
      context.setDefaultTimeout(12000);
      context.on('request', (request) => {
        const url = new URL(request.url());
        if (url.origin === origin && url.pathname.startsWith('/api/')) {
          const entry = {
            method: request.method(),
            path: url.pathname,
            headers: request.headers(),
          };
          calls.push(entry);
          headerReads.push(
            request
              .allHeaders()
              .then((headers) => {
                entry.headers = headers;
              })
              .catch(() => {
                /* A suspended/closed page can cancel optional metadata reads. */
              }),
          );
        }
      });
      return context;
    }
    const main = await context();
    t.after(() => main.close());
    const page = await main.newPage();
    await t.test(
      'legacy and protected navigation require authentication and reject external return paths',
      async () => {
        await page.goto(origin + '/skills');
        await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
        assert.match(page.url(), /\/login/);
        assert.equal(
          calls.some((c) => /skills|dashboard|weekly-plans|focus-sessions/.test(c.path)),
          false,
        );
        await page.goto(origin + '/login?returnUrl=https://evil.example');
        assert.equal(new URL(page.url()).origin, origin);
      },
    );
    await t.test(
      'registration, local SMTP delivery and explicit scanner-safe email verification',
      async () => {
        await page.goto(origin + '/register');
        await input(page, 'Display name', 'Synthetic Researcher');
        await input(page, 'Email address', email);
        await input(page, 'Password', password);
        await input(page, 'Confirm password', password);
        await page.getByRole('button', { name: 'Create account', exact: true }).click();
        await page
          .getByRole('status')
          .filter({ hasText: 'verification email is on its way' })
          .waitFor();
        assert.ok(h.mail.messages.some((message) => message.to === email));
        const mail = await (
          await fetch(
            'http://localhost:8025/api/v1/search?query=' + encodeURIComponent('to:' + email),
          )
        ).json();
        assert.ok(mail.messages.length > 0, 'Synthetic message must reach existing Mailpit');
        const initialToken = tokenFrom(h.mail.messages.find((message) => message.to === email));
        await page.goto(origin + '/verify-email');
        await input(page, 'Need a fresh verification link?', email);
        await page.getByRole('button', { name: 'Resend verification email' }).click();
        await page
          .getByRole('status')
          .filter({ hasText: 'fresh verification link is on its way' })
          .waitFor();
        const token = tokenFrom(
          h.mail.messages.findLast(
            (message) => message.to === email && message.subject.includes('Verify'),
          ),
        );
        assert.notEqual(token, initialToken, 'Resend must produce a fresh token');
        const before = calls.filter((c) => c.path === '/api/auth/email/verify').length;
        await page.goto(origin + '/auth/verify-email#token=' + token);
        await page.getByRole('button', { name: 'Confirm email', exact: true }).waitFor();
        assert.equal(calls.filter((c) => c.path === '/api/auth/email/verify').length, before);
        assert.equal(new URL(page.url()).hash, '');
        await page.getByRole('button', { name: 'Confirm email', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Email confirmed' }).waitFor();
        assert.equal((await main.request.get(origin + '/api/auth/me')).status(), 401);
      },
    );
    await t.test(
      'login retains exact passwords, ordered bootstrap, HttpOnly cookies and logout',
      async () => {
        const before = calls.length;
        await signIn(page, email);
        const bootstrap = calls
          .slice(before)
          .filter(
            (c) =>
              c.method === 'GET' &&
              ['/api/auth/me', '/api/workspaces/current', '/api/research/initialization'].includes(
                c.path,
              ),
          );
        assert.deepEqual(
          bootstrap.slice(-3).map((c) => c.path),
          ['/api/auth/me', '/api/workspaces/current', '/api/research/initialization'],
        );
        const cookie = (await main.cookies()).find((cookie) => cookie.name === 'phdq_auth_session');
        assert.ok(cookie?.httpOnly);
        assert.equal(cookie.sameSite, 'Lax');
        assert.equal(cookie.path, '/');
        assert.equal(
          await page.evaluate(() => globalThis.document.cookie.includes('phdq_auth_session')),
          false,
        );
        await signOut(page);
        await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
        assert.equal(
          (await main.cookies()).some((c) => c.name === 'phdq_auth_session'),
          false,
        );
        await Promise.all(headerReads);
        assert.ok(
          calls
            .filter((c) => c.method === 'POST')
            .every((c) => c.headers['x-phdq-auth'] === '1' && c.headers.origin === origin),
        );
      },
    );
    await require('./research-workflow.cjs')({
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
    });
    const chrome = path.join(
      process.env.ProgramFiles ?? '',
      'Google/Chrome/Application/chrome.exe',
    );
    if (fs.existsSync(chrome))
      await t.test(
        'installed Chrome: authenticated mobile shell, account and logout smoke',
        async () => {
          const chromeBrowser = await launchBrowser({ executablePath: chrome });
          browsers.chromeChromium = chromeBrowser.version();
          try {
            const chromeContext = await chromeBrowser.newContext({
              viewport: { width: 390, height: 844 },
              reducedMotion: 'reduce',
            });
            const p = await chromeContext.newPage();
            p.setDefaultTimeout(12000);
            await signIn(p, email);
            await p.goto(origin + '/app/account');
            await p.getByRole('heading', { name: 'Connected Accounts', exact: true }).waitFor();
            assert.ok((await chromeContext.cookies()).some((cookie) => cookie.httpOnly));
            assert.ok(await p.locator('main h1').isVisible());
            await signOut(p);
            assert.equal(await p.locator('pq-shell').count(), 0);
          } finally {
            await chromeBrowser.close();
          }
        },
      );
    await t.test(
      'password recovery is non-enumerating and reset never signs in automatically',
      async () => {
        await page.goto(origin + '/forgot-password');
        await input(page, 'Email address', email);
        await page.getByRole('button', { name: 'Send reset link' }).click();
        await page.getByRole('status').filter({ hasText: 'If this address is eligible' }).waitFor();
        const knownFeedback = await page
          .getByRole('status')
          .filter({ hasText: 'If this address is eligible' })
          .innerText();
        const delivered = h.mail.messages.length;
        await page.goto(origin + '/forgot-password');
        await input(page, 'Email address', 'e-m1-unknown-' + suffix + '@example.test');
        await page.getByRole('button', { name: 'Send reset link' }).click();
        await page.getByRole('status').filter({ hasText: 'If this address is eligible' }).waitFor();
        assert.equal(
          await page
            .getByRole('status')
            .filter({ hasText: 'If this address is eligible' })
            .innerText(),
          knownFeedback,
        );
        assert.equal(h.mail.messages.length, delivered);
        const reset = h.mail.messages.findLast(
          (message) => message.to === email && message.subject.includes('Reset'),
        );
        const token = tokenFrom(reset);
        const before = calls.filter((c) => c.path === '/api/auth/password/reset').length;
        await page.goto(origin + '/auth/reset-password#token=' + token);
        await input(page, 'New password', nextPassword);
        await input(page, 'Confirm password', nextPassword);
        assert.equal(calls.filter((c) => c.path === '/api/auth/password/reset').length, before);
        await page.getByRole('button', { name: 'Update password' }).click();
        await page.getByRole('status').filter({ hasText: 'Password updated' }).waitFor();
        assert.equal((await main.request.get(origin + '/api/auth/me')).status(), 401);
        await signIn(page, email, nextPassword);
        await signOut(page);
      },
    );
    await t.test(
      'used and invalid action tokens produce safe feedback without consuming on GET',
      async () => {
        const used = tokenFrom(
          h.mail.messages.findLast(
            (message) => message.to === email && message.subject.includes('Verify'),
          ),
        );
        for (const token of [used, 'x'.repeat(43)]) {
          await page.goto(origin + '/verify-email#token=' + token);
          await page.getByRole('button', { name: 'Confirm email', exact: true }).click();
          await page
            .locator('main [role=alert]')
            .filter({ hasText: 'invalid, expired or already used' })
            .waitFor();
        }
        const usedReset = tokenFrom(
          h.mail.messages.findLast(
            (message) => message.to === email && message.subject.includes('Reset'),
          ),
        );
        for (const token of [usedReset, 'z'.repeat(43)]) {
          await page.goto(origin + '/reset-password#token=' + token);
          await input(page, 'New password', nextPassword);
          await input(page, 'Confirm password', nextPassword);
          await page.getByRole('button', { name: 'Update password' }).click();
          await page
            .locator('main [role=alert]')
            .filter({ hasText: 'invalid, expired or already used' })
            .waitFor();
        }
      },
    );
    await t.test(
      'expired action tokens and resend rate feedback remain explicit and safe',
      async () => {
        const client = h.client();
        await client.flow();
        const expiredEmail = 'e-m1-expired-' + suffix + '@example.test';
        await client.request('/auth/register', {
          email: expiredEmail,
          displayName: 'Synthetic Expired',
          password,
          passwordConfirmation: password,
        });
        const token = tokenFrom(h.mail.messages.findLast((message) => message.to === expiredEmail));
        h.clock.advance(86400001);
        await page.goto(origin + '/verify-email#token=' + token);
        await page.getByRole('button', { name: 'Confirm email', exact: true }).click();
        await page
          .locator('main [role=alert]')
          .filter({ hasText: 'invalid, expired or already used' })
          .waitFor();
        await page.route('**/api/auth/email/resend', (route) =>
          route.fulfill({
            status: 429,
            contentType: 'application/json',
            body: JSON.stringify({
              code: 'RATE_LIMITED',
              message: 'not for display',
              details: { retryAfterSeconds: 60 },
            }),
          }),
        );
        await input(page, 'Need a fresh verification link?', email);
        await page.getByRole('button', { name: 'Resend verification email' }).click();
        await page.locator('main [role=alert]').filter({ hasText: 'Please wait' }).waitFor();
        await page.unroute('**/api/auth/email/resend');
        await client.flow();
        await client.request('/auth/password/forgot', { email });
        const reset = tokenFrom(
          h.mail.messages.findLast(
            (message) => message.to === email && message.subject.includes('Reset'),
          ),
        );
        h.clock.advance(1800001);
        await page.goto(origin + '/reset-password#token=' + reset);
        await input(page, 'New password', nextPassword);
        await input(page, 'Confirm password', nextPassword);
        await page.getByRole('button', { name: 'Update password' }).click();
        await page
          .locator('main [role=alert]')
          .filter({ hasText: 'invalid, expired or already used' })
          .waitFor();
      },
    );
    await t.test('same-origin proxy preserves exact Origin, CSRF and cookie behavior', async () => {
      const forged = await fetch(origin + '/api/auth/flow', {
        method: 'POST',
        headers: {
          Origin: 'http://127.0.0.1:4300',
          'content-type': 'application/json',
          'X-PhDQ-Auth': '1',
        },
        body: '{}',
      });
      assert.equal(forged.status, 403);
      const rejected = await page.evaluate(async () => {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-PhDQ-Auth': '1' },
          body: JSON.stringify({ email: 'unreachable@example.test' }),
        });
        return response.status;
      });
      assert.equal(rejected, 403);
      assert.ok(calls.some((c) => c.path === '/api/auth/login' && c.headers['x-csrf-token']));
    });
    await t.test(
      'Google initiation and popup result use actual mock OIDC PKCE/JWT validation',
      async () => {
        const google = await context();
        try {
          await google.route(provider.issuer + '/authorize**', (route) => {
            const query = provider.authorize(route.request().url(), {
              sub: 'e-m1-' + suffix,
              email: 'e-m1-' + suffix + '@gmail.com',
              email_verified: true,
            });
            return route.fulfill({
              status: 302,
              headers: { location: origin + '/api/auth/google/callback?' + query },
              body: '',
            });
          });
          const g = await google.newPage();
          await g.goto(origin + '/login');
          await g.getByRole('button', { name: 'Continue with Google', exact: true }).click();
          await g
            .getByRole('heading', { name: 'Your research journey' })
            .waitFor({ timeout: 30000 });
          assert.ok(provider.exchangeCount > 0);
        } finally {
          await google.close();
        }
      },
    );
    await t.test('Google cancellation and identity collision never merge accounts', async () => {
      const google = await context();
      try {
        await google.route(provider.issuer + '/authorize**', (route) =>
          route.fulfill({ contentType: 'text/html', body: '<p>Synthetic provider</p>' }),
        );
        const g = await google.newPage();
        await g.goto(origin + '/login');
        const popup = google.waitForEvent('page');
        await g.getByRole('button', { name: 'Continue with Google', exact: true }).click();
        const providerPage = await popup;
        await providerPage.waitForURL(provider.issuer + '/authorize**');
        await providerPage.close();
        await g.locator('main [role=alert]').filter({ hasText: 'closed or expired' }).waitFor();
        await google.unroute(provider.issuer + '/authorize**');
        await google.route(provider.issuer + '/authorize**', (route) => {
          const query = provider.authorize(route.request().url(), {
            sub: 'collision-' + suffix,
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
        await g.getByRole('button', { name: 'Continue with Google', exact: true }).click();
        await g
          .locator('main [role=alert]')
          .filter({ hasText: 'never merged automatically' })
          .waitFor({ timeout: 30000 });
      } finally {
        await google.close();
      }
    });
    for (const width of [1440, 390])
      for (const theme of ['dark', 'light'])
        await t.test(
          width + 'px ' + theme + ' authentication layouts and screenshots',
          async () => {
            const visual = await context({
              viewport: { width, height: 1000 },
              reducedMotion: 'reduce',
            });
            try {
              await visual.addInitScript(
                (theme) => globalThis.localStorage.setItem('phd-quest-theme', theme),
                theme,
              );
              const p = await visual.newPage();
              for (const [name, url] of [
                ['welcome', '/'],
                ['login', '/login'],
                ['register', '/register'],
                ['verify', '/verify-email'],
                ['forgot', '/forgot-password'],
                ['reset', '/reset-password#token=' + 'v'.repeat(43)],
              ]) {
                await p.goto(origin + url, { waitUntil: 'networkidle' });
                await p.locator('main h1').waitFor();
                const state = await p.evaluate(() => ({
                  width: globalThis.innerWidth,
                  scroll: globalThis.document.documentElement.scrollWidth,
                  theme: globalThis.document.documentElement.dataset.theme,
                  labels: [...globalThis.document.querySelectorAll('main input')].every(
                    (input) => input.labels.length > 0,
                  ),
                }));
                assert.equal(state.theme, theme);
                assert.ok(state.scroll <= state.width + 2, name + ' horizontal overflow');
                assert.ok(state.labels);
                if (width === 1440 || name === 'login' || name === 'register')
                  await p.screenshot({
                    path: path.join(screenshotDir, name + '-' + theme + '-' + width + '.png'),
                    fullPage: true,
                  });
              }
            } finally {
              await visual.close();
            }
          },
        );
    await t.test('keyboard navigation, password visibility and theme controls work', async () => {
      const keyboard = await context({
        viewport: { width: 390, height: 900 },
        reducedMotion: 'reduce',
      });
      try {
        const p = await keyboard.newPage();
        await p.goto(origin + '/login');
        await p.getByRole('heading', { name: 'Welcome back.' }).waitFor();
        await p.bringToFront();
        await p.keyboard.press('Tab');
        assert.equal(await p.locator(':focus').innerText(), 'Skip to content');
        const theme = p.getByRole('switch', { name: 'Dark theme', checked: true });
        await theme.focus();
        await p.keyboard.press('Enter');
        await p.getByRole('switch', { name: 'Dark theme', checked: false }).waitFor();
        await p.getByRole('button', { name: 'Show password' }).click();
        await p.getByRole('button', { name: 'Hide password' }).waitFor();
        assert.equal(await p.getByLabel('Password', { exact: true }).getAttribute('type'), 'text');
        await p.getByRole('button', { name: 'Hide password' }).focus();
        await p.keyboard.press('Tab');
        await p.keyboard.press('Shift+Tab');
        assert.notEqual(
          await p
            .locator(':focus')
            .evaluate((element) => globalThis.getComputedStyle(element).outlineStyle),
          'none',
        );
      } finally {
        await keyboard.close();
      }
    });
    await t.test(
      'private credentials and research are never persisted in browser storage',
      async () => {
        const stored = await page.evaluate(() => Object.keys(globalThis.localStorage));
        assert.ok(stored.every((key) => key === 'phd-quest-theme'));
      },
    );
    fs.writeFileSync(
      path.join(screenshotDir, '../browser-evidence.json'),
      JSON.stringify(
        {
          runtime:
            'owned UUID database; native 4301; temporary actual API; signed mock OIDC; synthetic Mailpit',
          browsers,
          unavailableEngines: ['Firefox', 'WebKit'],
          screenshots: fs
            .readdirSync(screenshotDir)
            .filter((name) => name.endsWith('.png'))
            .sort(),
          note: 'Actual BFCache return and persisted event verified. Live providers and manual screen-reader/visual acceptance remain pending.',
        },
        null,
        2,
      ) + '\n',
    );
  },
);
