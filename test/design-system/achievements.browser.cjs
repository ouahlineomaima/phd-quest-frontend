// Ownership-verified UX demo. Research mutations are intercepted; real persisted data is compared.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-08');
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
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const checks = [],
    errors = [],
    writes = [];
  let fixture = 'initial',
    reads = 0,
    headers,
    definitions;
  const snapshot = () =>
    definitions.map((row) => ({
      ...row,
      unlockedAt:
        row.code === 'first_task'
          ? '2026-12-01T10:00:00Z'
          : row.code === 'first_plan'
            ? '2026-12-04T10:00:00Z'
            : fixture !== 'initial' && ['hundred_xp', 'ten_tasks'].includes(row.code)
              ? '2026-12-06T10:00:00Z'
              : fixture === 'restored' && row.code === 'first_goal'
                ? '2026-12-05T10:00:00Z'
                : null,
      progress:
        row.code === 'ten_tasks'
          ? { current: 3, target: 10, unit: 'distinct tasks', percentage: 30 }
          : null,
    }));
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
      !url.pathname.startsWith('/api/auth/')
    ) {
      writes.push(url.pathname);
      assert.ok(headers, 'Obtain actual scoped proof headers first');
      if (
        url.pathname === '/api/goals/000000000000000000000008/complete' ||
        url.pathname === '/api/backup/import' ||
        url.pathname === '/api/weekly-plans/planning/preview' ||
        url.pathname === '/api/supervisors/000000000000000000000008'
      )
        return route.fulfill({ status: 200, headers, json: {} });
      if (url.pathname === '/api/goals/000000000000000000000009/complete')
        return route.fulfill({
          status: 409,
          headers,
          json: { message: 'Synthetic stale operation' },
        });
      throw new Error('Unapproved test mutation blocked: ' + url.pathname);
    }
    if (url.pathname === '/api/achievements') {
      const response = await route.fetch();
      assert.equal(response.ok(), true);
      headers = {
        'content-type': 'application/json',
        'x-phdq-workspace': response.headers()['x-phdq-workspace'],
        'x-phdq-session': response.headers()['x-phdq-session'],
      };
      definitions = await response.json();
      reads++;
      return fixture ? route.fulfill({ response, json: snapshot() }) : route.fulfill({ response });
    }
    return route.continue();
  });
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true);
    return response.json();
  };
  const mutate = async (path) => {
    await page.evaluate(
      (endpoint) =>
        new Promise((resolve) => {
          const shell = globalThis.ng.getComponent(globalThis.document.querySelector('pq-shell'));
          shell.achievements.api
            .change(
              endpoint.startsWith('goals/') || endpoint.startsWith('supervisors/')
                ? 'PATCH'
                : 'POST',
              endpoint,
              {},
            )
            .subscribe({ next: () => resolve(), error: () => resolve() });
        }),
      path,
    );
  };
  const settled = async () => {
    await page.waitForFunction(() => {
      const element = globalThis.document.querySelector('pq-shell');
      if (!element || !globalThis.ng) return false;
      const state = globalThis.ng.getComponent(element)?.achievements;
      if (!state) return false;
      return !state.loading() && !state.queued;
    });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)),
        ),
    );
  };
  const cardCount = (count) =>
    page.waitForFunction(
      (value) =>
        globalThis.document.querySelectorAll('pq-achievements .achievement-grid > pq-card')
          .length === value,
      count,
    );
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    await settled();
    const before = (await get('backup/export')).data;
    assert.equal(await page.locator('.achievement-toast').count(), 0);
    await page.locator('a[href="/app/achievements"]').first().click();
    await page.getByRole('heading', { name: 'Achievements', exact: true }).waitFor();
    await settled();
    const cards = page.locator('pq-achievements .achievement-grid > pq-card');
    await cardCount(8);
    assert.equal(await cards.count(), 8);
    assert.equal(await cards.nth(0).locator('h2').innerText(), 'A week with direction');
    assert.equal(await cards.nth(1).locator('h2').innerText(), 'The first step');
    assert.equal(
      await page.getByRole('button', { name: /Refresh achievements|Check eligible/ }).count(),
      0,
    );
    const chips = page.getByRole('group', { name: 'Achievement status', exact: true });
    await chips.getByRole('button', { name: 'Locked', exact: true }).click();
    await cardCount(6);
    assert.equal(await cards.count(), 6);
    assert.equal(
      await page
        .getByRole('progressbar', { name: 'Ten steps forward: 3 of 10 distinct tasks' })
        .getAttribute('aria-valuenow'),
      '30',
    );
    await chips.getByRole('button', { name: 'Unlocked', exact: true }).focus();
    await page.keyboard.press('Enter');
    await cardCount(2);
    assert.equal(await cards.count(), 2);
    assert.ok((await cards.first().locator('time').innerText()).includes('4 Dec 2026'));
    await chips.getByRole('button', { name: 'All', exact: true }).click();
    checks.push(
      'shared chips, keyboard filtering, recent-first sorting, authoritative progress and human-readable dates',
    );
    const previousReads = reads;
    await mutate('goals/000000000000000000000009/complete');
    await mutate('weekly-plans/planning/preview');
    await mutate('supervisors/000000000000000000000008');
    await page.waitForTimeout(250);
    assert.equal(reads, previousReads);
    assert.equal(await page.locator('.achievement-toast').count(), 0);
    checks.push(
      'failed operations, previews and unrelated saves never trigger eligibility reads or unlock notices',
    );
    await page
      .locator('.toast[data-tone="error"]')
      .getByRole('button', { name: 'Dismiss notification' })
      .click();
    fixture = 'unlocked';
    await mutate('goals/000000000000000000000008/complete');
    await settled();
    const notice = page.locator('.achievement-toast');
    await notice.waitFor();
    assert.equal(await notice.count(), 1);
    const firstTitle = await notice.locator('strong').innerText();
    assert.ok(['Building momentum', 'Ten steps forward'].includes(firstTitle));
    assert.ok(await notice.locator('pq-icon').first().isVisible());
    assert.ok((await notice.getByRole('status').innerText()).includes('Achievement unlocked'));
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({
      path: path.join(output, 'unlock-notification-desktop.png'),
      animations: 'disabled',
    });
    await notice.getByRole('button', { name: 'Dismiss notification' }).click();
    await page.waitForFunction((title) => {
      const value = globalThis.document.querySelector('.achievement-toast strong')?.textContent;
      return value && value !== title;
    }, firstTitle);
    assert.equal(await notice.count(), 1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    await page.screenshot({
      path: path.join(output, 'unlock-notification-mobile.png'),
      animations: 'disabled',
    });
    const notificationBounds = await notice.boundingBox();
    assert.ok(notificationBounds.x >= 0 && notificationBounds.x + notificationBounds.width <= 390);
    await page.setViewportSize({ width: 1440, height: 900 });
    await notice.getByRole('button', { name: 'Dismiss notification' }).click();
    await notice.waitFor({ state: 'detached' });
    assert.equal(await notice.count(), 0);
    await mutate('goals/000000000000000000000008/complete');
    await settled();
    assert.equal(await notice.count(), 0);
    checks.push(
      'successful saves synchronize and queue two genuine transition notices individually; repeat saves are silent',
    );
    fixture = 'restored';
    await mutate('backup/import');
    await settled();
    assert.equal(await notice.count(), 0);
    await page.locator('a[href="/app/dashboard"]').first().click();
    await page.locator('a[href="/app/achievements"]').first().click();
    await settled();
    assert.equal(await notice.count(), 0);
    checks.push('historical restore, navigation and initial loads never announce existing unlocks');
    fixture = null;
    await page.reload();
    await settled();
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const dark of [true, false]) {
        const toggle = page.getByRole('switch', { name: 'Dark theme', exact: true });
        if ((await toggle.getAttribute('aria-checked')) !== String(dark)) await toggle.click();
        await page.waitForTimeout(150);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
        );
        await page.screenshot({
          path: path.join(output, `achievements-${size.width}-${dark ? 'dark' : 'light'}.png`),
          fullPage: true,
          animations: 'disabled',
        });
      }
    }
    assert.equal(await notice.count(), 0);
    assert.deepEqual((await get('backup/export')).data, before);
    assert.deepEqual(errors, []);
    checks.push(
      'dark/light desktop, small laptop and mobile layouts; original persisted demo records unchanged; no browser errors',
    );
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify({ pass: checks.length, checks, interceptedMutations: writes.length }, null, 2),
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
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
