/* global document, ng */
// Explicit local UX-demo smoke check; not part of the unit-test glob.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
async function main() {
  const config = configuration(),
    mongo = await new MongoClient(URI).connect();
  await ownedDatabase(mongo, config);
  await mongo.close();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const pages = [],
    blocked = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
      !['/api/auth/flow', '/api/auth/login', '/api/auth/logout'].includes(url.pathname)
    ) {
      blocked.push(url.pathname);
      await route.abort();
      return;
    }
    if (/^\/api\/activity\/daily\/\d{4}-\d{2}-\d{2}\/events$/.test(url.pathname)) {
      const response = await route.fetch();
      const body = await response.json();
      assert.equal(response.status(), 200);
      const number = Number(url.searchParams.get('page') ?? 1),
        size = Number(url.searchParams.get('pageSize') ?? 5);
      pages.push({ page: number, size });
      // Test-only bounded pages. Real aggregates and ownership headers are retained.
      // Actual database pagination is verified by accepted backend Part 1 evidence.
      const count = 10;
      body.items = Array.from(
        { length: Math.max(0, Math.min(size, count - (number - 1) * size)) },
        (_, i) => ({
          id: 'synthetic-focus-' + ((number - 1) * size + i),
          type: 'focus',
          occurredAt: body.meta.date + 'T10:00:00Z',
          label: 'Synthetic page record ' + ((number - 1) * size + i + 1),
          xpEarned: 0,
          tasksCompleted: 0,
          focusSeconds: 60,
        }),
      );
      body.pagination = {
        page: number,
        pageSize: size,
        total: count,
        totalPages: Math.ceil(count / size),
        hasPrevious: number > 1,
        hasNext: number < Math.ceil(count / size),
      };
      await route.fulfill({ response, json: body });
      return;
    }
    await route.continue();
  });
  const exportData = () =>
    page.evaluate(async () => {
      const response = await fetch('/api/backup/export');
      if (!response.ok) throw Error('Export failed');
      return (await response.json()).data;
    });
  try {
    await page.goto('http://localhost:4200/auth/sign-in');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).tap();
    await page.waitForURL('**/app/dashboard');
    const before = await exportData();
    await page.goto('http://localhost:4200/app/activity');
    await page.locator('pq-activity').waitFor();
    await page.waitForFunction(
      () =>
        ng.getComponent(document.querySelector('pq-activity'))?.events.value()?.pagination.total ===
        10,
    );
    await page.locator('.daily-totals, .history-unavailable').waitFor();
    const date = await page.evaluate(() =>
      ng.getComponent(document.querySelector('pq-activity')).selectedDate(),
    );
    const beforeTotals = await page.locator('.daily-totals').allTextContents();
    assert.equal(await page.locator('.event-list li').count(), 5);
    await page.getByRole('button', { name: 'Next page', exact: true }).tap();
    await page.waitForFunction(
      () =>
        ng.getComponent(document.querySelector('pq-activity')).events.value()?.pagination.page ===
        2,
    );
    assert.equal(await page.locator('.event-list li').count(), 5);
    assert.match(await page.locator('.event-list').innerText(), /Synthetic page record 6/);
    assert.deepEqual(await page.locator('.daily-totals').allTextContents(), beforeTotals);
    assert.ok(pages.some((query) => query.page === 2 && query.size === 5));
    const cell = page.locator(`[data-section=heatmap] button[data-date="${date}"]`);
    await cell.scrollIntoViewIfNeeded();
    const box = await cell.boundingBox();
    assert.ok(
      box.width >= 24 && box.height >= 24,
      'Coarse-pointer heatmap targets are at least 24px',
    );
    await cell.tap();
    await page.waitForFunction(
      () =>
        ng.getComponent(document.querySelector('pq-activity')).events.value()?.pagination.page ===
        1,
    );
    assert.equal(
      await page.evaluate(() =>
        ng.getComponent(document.querySelector('pq-activity')).selectedDate(),
      ),
      date,
    );
    assert.deepEqual(await exportData(), before);
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        pass: 3,
        checks: [
          'bounded synthetic event pages request page 2 and preserve actual totals',
          '24px touch targets and native tap selection/page reset',
          'unchanged stored demo research',
        ],
        databasePagination:
          'accepted backend Part 1 evidence reused; overflow pages here are test-only API responses',
      }),
    );
  } finally {
    await page
      .evaluate(async () => {
        const shell = document.querySelector('pq-shell');
        const auth = shell && ng.getComponent(shell).auth;
        if (auth?.state().kind === 'authenticated') await auth.logout();
      })
      .catch(() => {});
    await context.close();
    await browser.close();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
