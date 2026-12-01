const test = require('node:test');
/* global localStorage, document, innerWidth, getComputedStyle */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('../../../phd-quest-backend/test/safety/browser.cjs');
const origin = 'http://localhost:4200';
const out = path.resolve('docs/feature-3.11/screenshots');
fs.mkdirSync(out, { recursive: true });
const evidence = {
  mockDataOnly: true,
  realApiRequests: 0,
  providerRequests: 0,
  checks: [],
  screenshots: [],
};
const identity = {
  'X-PhDQ-User': 'synthetic-user',
  'X-PhDQ-Session': 'synthetic-session',
  'X-PhDQ-Workspace': 'synthetic-workspace',
};
async function fixture(
  browser,
  {
    theme = 'dark',
    width = 1440,
    signedIn = false,
    setup = false,
    reducedMotion = 'no-preference',
  } = {},
) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion });
  const page = await context.newPage(),
    calls = [],
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((value) => localStorage.setItem('phd-quest-theme', value), theme);
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    calls.push({ method: request.method(), path: url.pathname });
    if (request.method() !== 'GET')
      return route.fulfill({ status: 403, json: { code: 'SYNTHETIC_TEST_REFUSAL' } });
    if (!signedIn) return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } });
    const data = {
      '/api/auth/me': {
        user: {
          id: identity['X-PhDQ-User'],
          displayName: 'Example Researcher',
          email: 'reader@example.test',
          status: 'active',
          emailVerifiedAt: '2026-12-01',
          timezone: 'Africa/Casablanca',
        },
        methods: ['password'],
      },
      '/api/workspaces/current': {
        id: identity['X-PhDQ-Workspace'],
        name: 'Example workspace',
        type: 'PERSONAL',
        role: 'OWNER',
      },
      '/api/research/initialization': {
        state: setup ? 'not_requested' : 'empty',
        canInitialize: true,
        templateVersion: null,
        initializedAt: null,
      },
      '/api/auth/csrf': { csrfToken: 'synthetic-csrf' },
      '/api/focus-sessions/current': null,
      '/api/health': { status: 'ok', application: 'phd-quest-auth' },
      '/api/gamification/summary': {
        totalXp: 0,
        playerLevel: 1,
        xpIntoLevel: 0,
        xpForNextLevel: 100,
        xpRemainingToNextLevel: 100,
        levelProgressPercent: 0,
        currentStreak: 0,
        longestStreak: 0,
        totalCompletedTasks: 0,
        timezone: 'Africa/Casablanca',
        asOf: '2026-12-01T12:00:00Z',
        todayActivity: {
          date: '2026-12-01',
          taskCompletionCount: 0,
          firstActivityAt: null,
          lastActivityAt: null,
        },
      },
    };
    return route.fulfill({
      status: url.pathname in data ? 200 : 404,
      headers: identity,
      json: url.pathname in data ? data[url.pathname] : { code: 'SYNTHETIC_NOT_FOUND' },
    });
  });
  return { page, calls, errors, close: () => context.close() };
}
async function ready(page) {
  await page.locator('pq-landing h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}
async function overflow(page) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'No horizontal overflow',
  );
}

test('Feature 3.11: affected public UI only; all API traffic mocked', async (t) => {
  const browser = await launchBrowser();
  t.after(() => browser.close());
  await t.test(
    'both themes at desktop, tablet and mobile; synthetic preview and hidden video',
    async () => {
      for (const theme of ['dark', 'light'])
        for (const width of [1440, 768, 390]) {
          const f = await fixture(browser, { theme, width });
          try {
            await f.page.goto(origin);
            await ready(f.page);
            await overflow(f.page);
            assert.equal(await f.page.locator('.feature-card').count(), 4);
            assert.equal(await f.page.locator('details').count(), 4);
            assert.equal(await f.page.locator('video, #product-video-title').count(), 0);
            assert.ok((await f.page.locator('figcaption').innerText()).includes('fictional'));
            assert.ok(f.calls.every((c) => c.path === '/api/auth/me' && c.method === 'GET'));
            assert.deepEqual(f.errors, []);
            const contrast = await f.page.evaluate(() => {
              const luminance = (color) => {
                const rgb = color
                  .match(/[\d.]+/g)
                  .slice(0, 3)
                  .map(Number)
                  .map((c) => {
                    c /= 255;
                    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                  });
                return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
              };
              return ['.feature-card p', 'summary', '.cta.primary'].map((selector) => {
                const el = document.querySelector(selector);
                let bg = el;
                while (getComputedStyle(bg).backgroundColor === 'rgba(0, 0, 0, 0)')
                  bg = bg.parentElement;
                const a = luminance(getComputedStyle(el).color),
                  b = luminance(getComputedStyle(bg).backgroundColor);
                return { selector, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
              });
            });
            for (const sample of contrast)
              assert.ok(sample.ratio >= 4.5, `${theme} ${sample.selector} text contrast >= 4.5`);
            const file = `landing-${theme}-${width}.png`;
            await f.page.screenshot({
              path: path.join(out, file),
              fullPage: true,
              animations: 'disabled',
            });
            evidence.screenshots.push(file);
            if (theme === 'dark' && width === 1440)
              await f.page.screenshot({
                path: 'public/social-preview.png',
                clip: { x: 120, y: 0, width: 1200, height: 630 },
                animations: 'disabled',
              });
          } finally {
            await f.close();
          }
        }
    },
  );
  await t.test('theme, anchors, keyboard FAQ, CTAs and footer', async () => {
    const f = await fixture(browser);
    try {
      await f.page.goto(origin);
      await ready(f.page);
      await f.page.getByRole('button', { name: 'Switch to light theme' }).click();
      assert.equal(await f.page.locator('html').getAttribute('data-theme'), 'light');
      assert.equal(await f.page.evaluate(() => localStorage.getItem('phd-quest-theme')), 'light');
      await f.page.getByRole('link', { name: 'Features', exact: true }).click();
      assert.ok(f.page.url().endsWith('#features'));
      const summary = f.page.locator('summary').first();
      await summary.focus();
      await summary.press('Enter');
      assert.equal(await f.page.locator('details').first().getAttribute('open'), '');
      await summary.press('Enter');
      assert.equal(await f.page.locator('details[open]').count(), 0);
      assert.equal(await f.page.locator('footer a').count(), 1);
      assert.ok(
        (await f.page.locator('meta[property="og:title"]').getAttribute('content')).includes(
          'extraordinary',
        ),
      );
      await f.page.getByRole('link', { name: 'Get started', exact: true }).click();
      await f.page.getByRole('heading', { name: 'Start your next chapter.' }).waitFor();
      assert.ok(f.page.url().endsWith('/register'));
      await f.page.goto(origin);
      await ready(f.page);
      await f.page.getByRole('link', { name: 'Sign in', exact: true }).click();
      await f.page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
      assert.ok(f.calls.every((c) => c.method === 'GET'));
    } finally {
      await f.close();
    }
  });
  await t.test('320px and reduced motion retain keyboard access and fit', async () => {
    const f = await fixture(browser, { width: 320, reducedMotion: 'reduce' });
    try {
      await f.page.goto(origin);
      await ready(f.page);
      await overflow(f.page);
      assert.equal(
        await f.page
          .locator('.wave')
          .first()
          .evaluate((e) => getComputedStyle(e).animationName),
        'none',
      );
      assert.equal(
        await f.page.locator('html').evaluate((e) => getComputedStyle(e).scrollBehavior),
        'auto',
      );
      await f.page.keyboard.press('Tab');
      assert.equal(
        await f.page.locator('.skip-link').evaluate((e) => e === document.activeElement),
        true,
      );
    } finally {
      await f.close();
    }
  });
  await t.test(
    'authenticated navigation never replaces the static preview with private data',
    async () => {
      const f = await fixture(browser, { signedIn: true });
      try {
        await f.page.goto(origin);
        await ready(f.page);
        await f.page
          .getByRole('link', { name: /Open dashboard/ })
          .first()
          .waitFor();
        assert.equal(
          await f.page
            .getByRole('link', { name: /Open dashboard/ })
            .first()
            .getAttribute('href'),
          '/app/dashboard',
        );
        assert.ok((await f.page.locator('.preview-metrics').innerText()).includes('240'));
        assert.ok(
          f.calls.every((c) =>
            [
              '/api/auth/me',
              '/api/workspaces/current',
              '/api/research/initialization',
              '/api/auth/csrf',
            ].includes(c.path),
          ),
        );
        assert.deepEqual(f.errors, []);
      } finally {
        await f.close();
      }
    },
  );
  await t.test('onboarding keeps all three choices; no account/research mutations', async () => {
    for (const theme of ['dark', 'light'])
      for (const width of [1440, 390]) {
        const f = await fixture(browser, { theme, signedIn: true, setup: true, width });
        try {
          await f.page.goto(origin + '/app/setup');
          await f.page.getByRole('heading', { name: 'Your research journey' }).waitFor();
          for (const name of [
            'Use the default journey',
            'Choose a backup',
            'Continue without defaults',
          ])
            assert.equal(await f.page.getByRole('button', { name, exact: true }).count(), 1);
          await overflow(f.page);
          assert.deepEqual(f.errors, []);
          assert.ok(f.calls.every((c) => c.method === 'GET'));
          const file = `onboarding-${theme}-${width}.png`;
          await f.page.screenshot({
            path: path.join(out, file),
            fullPage: true,
            animations: 'disabled',
          });
          evidence.screenshots.push(file);
        } finally {
          await f.close();
        }
      }
  });
  evidence.checks = [
    'responsive themes and sampled text contrast',
    'navigation/theme/FAQ',
    'reduced motion/320px',
    'authenticated public preview isolation',
    'desktop/mobile onboarding choices',
  ];
  fs.writeFileSync(
    'docs/feature-3.11/browser-evidence.json',
    JSON.stringify(evidence, null, 2) + '\n',
  );
});
