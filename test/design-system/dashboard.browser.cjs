const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const output = path.resolve('.artifacts/feature-3.13/review-02');
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = (value) => structuredClone(value);
async function main() {
  fs.mkdirSync(output, { recursive: true });
  const cfg = configuration();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find((file) => fs.existsSync(file));
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(),
    errors = [],
    blockedWrites = [],
    requests = [],
    fixtureErrors = [];
  let mode = 'live',
    release;
  const releaseResponse = async () => {
    for (let i = 0; !release && i < 100; i++) await page.waitForTimeout(20);
    assert.equal(typeof release, 'function', 'Delayed response reached the browser fixture');
    const resume = release;
    release = undefined;
    resume();
  };
  try {
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('**/*', async (route) => {
      try {
        const request = route.request(),
          url = new URL(request.url());
        if (url.origin !== 'http://localhost:4200') return route.abort('blockedbyclient');
        if (
          !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
          !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
        ) {
          blockedWrites.push(url.pathname);
          return route.abort('blockedbyclient');
        }
        if (url.pathname.startsWith('/api/')) requests.push(url.pathname);
        if (
          /^\/api\/weekly-plans\/[a-f0-9]{24}$/.test(url.pathname) &&
          mode === 'missing-reference'
        )
          return route.fulfill({
            status: 404,
            json: { statusCode: 404, code: 'NOT_FOUND', message: 'Task reference unavailable' },
          });
        if (url.pathname !== '/api/dashboard' || mode === 'live' || mode === 'missing-reference')
          return route.continue();
        if (mode === 'error')
          return route.fulfill({
            status: 503,
            json: { statusCode: 503, message: 'Synthetic unavailable state' },
          });
        const response = await route.fetch(),
          data = await response.json();
        if (mode === 'loading')
          await new Promise((resolve) => {
            release = resolve;
          });
        if (mode === 'empty') {
          Object.assign(data.week, {
            planId: null,
            title: null,
            progress: null,
            plannedMinutes: 0,
            todayTasks: [],
            days: data.week.days.map((d) => ({
              ...d,
              plannedMinutes: 0,
              actualMinutes: 0,
              totalTasks: 0,
              completedTasks: 0,
            })),
          });
          Object.assign(data.research, {
            preparation: null,
            current: null,
            completedLevels: 0,
            totalLevels: 0,
            checkpointCompleted: 0,
            checkpointTotal: 0,
          });
          data.goals = { activeCount: 0, items: [] };
          data.recentActivity = [];
          data.skills = { totalActive: 0, inDevelopment: 0, advanced: 0, recentlyImproved: [] };
          data.meetings = { counts: { preparation: 0, followUp: 0, overdue: 0 }, next: null };
          data.achievements = { total: data.achievements.total, unlocked: 0, recent: [] };
        }
        if (mode === 'recorded-high') {
          data.week.days[0].actualMinutes = 500;
          data.week.progress.actualRecordedMinutes = data.week.days.reduce(
            (sum, d) => sum + d.actualMinutes,
            0,
          );
        }
        if (mode === 'preparation') {
          const camp = clone(data.research.preparation);
          camp.status = 'current';
          camp.completedAt = null;
          data.research.current = camp;
          data.research.preparation = camp;
          data.research.completedLevels = 0;
          data.research.checkpointCompleted = 0;
          data.research.checkpointTotal = camp.checkpoints.length;
        }
        return route.fulfill({ response, json: data });
      } catch {
        fixtureErrors.push('Dashboard browser fixture request failed');
        await route.abort().catch(() => {});
      }
    });
    await page.goto('http://localhost:4200/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const raw = await (await context.request.get('http://localhost:4200/api/dashboard')).json();
    const before = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    const ready = async () => {
      await page.locator('[data-widget="skills"] .skill-distribution').waitFor();
    };
    await ready();
    await page.locator('[data-widget="activity"] a').first().waitFor();
    const widgetOrder = await page
      .locator('[data-widget]')
      .evaluateAll((elements) => elements.map((el) => el.dataset.widget));
    assert.deepEqual(widgetOrder, [
      'today',
      'meeting',
      'workload',
      'roadmap',
      'goals',
      'skills',
      'activity',
      'achievements',
    ]);
    assert.equal(await page.locator('.metrics pq-stat').count(), 3);
    assert.ok(
      (await page.locator('.metrics pq-stat').nth(0).innerText()).includes(
        raw.week.progress.completionPercent + '%',
      ),
    );
    assert.ok(
      (await page.locator('.metrics pq-stat').nth(2).innerText()).includes(
        String(raw.goals.activeCount),
      ),
    );
    assert.equal(
      await page.locator('pq-ring').getAttribute('aria-valuenow'),
      String(Math.round((raw.research.completedLevels / raw.research.totalLevels) * 100)),
    );
    assert.equal(
      await page
        .getByRole('progressbar', { name: 'Current chapter checkpoints validated' })
        .getAttribute('aria-valuenow'),
      String((raw.research.checkpointCompleted / raw.research.checkpointTotal) * 100),
    );
    assert.equal(
      await page.locator('.activity-list li').count(),
      Math.min(5, raw.recentActivity.length),
    );
    assert.equal(await page.locator('.chart-day').count(), 7);
    assert.equal(await page.locator('.chart-day.today').count(), 1);
    assert.ok((await page.locator('[data-widget="goals"]').innerText()).includes('Manual goal'));
    assert.ok(
      (await page.locator('[data-widget="goals"]').innerText()).includes(
        'Ready for manual validation',
      ),
    );
    const planRequests = requests.filter((url) => /^\/api\/weekly-plans\/[a-f0-9]{24}$/.test(url));
    assert.equal(
      planRequests.length,
      new Set(planRequests).size,
      'Reference reads batched once per distinct plan',
    );
    assert.ok(
      !requests.some((url) =>
        ['/api/research-skills/summary', '/api/supervisor-meetings/summary'].includes(url),
      ),
      'No duplicate summary calls',
    );
    const cases = [];
    for (const [width, height] of [
      [1440, 900],
      [1366, 650],
      [1280, 600],
      [1024, 768],
      [768, 900],
      [390, 844],
      [320, 740],
    ]) {
      for (const theme of ['dark', 'light']) {
        await page.setViewportSize({ width, height });
        const toggle = page.getByRole('switch', { name: 'Dark theme' });
        if (((await toggle.getAttribute('aria-checked')) === 'true') !== (theme === 'dark'))
          await toggle.click();
        await page.locator('main').evaluate((el) => {
          el.scrollTo({ top: 0, behavior: 'instant' });
        });
        await page.waitForTimeout(180);
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
          ),
          `${width} no document overflow`,
        );
        assert.ok(
          await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          `${width} no dashboard overflow`,
        );
        const columns = await page
          .locator('.widget-grid')
          .evaluate((el) => globalThis.getComputedStyle(el).gridTemplateColumns.split(' ').length);
        const available = (await page.locator('pq-dashboard').boundingBox()).width;
        assert.equal(columns, width <= 760 || available <= 620 ? 1 : 2);
        if ([1440, 1280, 390].includes(width)) {
          await page.screenshot({ path: path.join(output, `${theme}-${width}x${height}-top.png`) });
          await page.locator('main').evaluate((el) => {
            el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
          });
          await page.waitForTimeout(200);
          await page.screenshot({
            path: path.join(output, `${theme}-${width}x${height}-bottom.png`),
          });
        }
        cases.push(`${width}x${height} ${theme} PASS`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const refresh = page.getByRole('button', { name: 'Refresh dashboard', exact: true });
    mode = 'recorded-high';
    await refresh.click();
    await page.getByText('Scale: 500 min', { exact: true }).waitFor();
    assert.equal(
      await page
        .locator('.bars .recorded')
        .first()
        .evaluate((el) => el.style.height),
      '100%',
    );
    assert.equal(
      await page
        .getByRole('progressbar', { name: 'Recorded workload against weekly baseline' })
        .getAttribute('aria-valuenow'),
      '100',
    );
    mode = 'preparation';
    await refresh.click();
    await page
      .getByText('Preparation Camp · Pre-PhD, independent of research years', { exact: true })
      .waitFor();
    mode = 'empty';
    await refresh.click();
    await page.getByText('Plan your next steps', { exact: true }).waitFor();
    for (const text of [
      'No upcoming meeting',
      'Your week at a glance',
      'Your journey starts here',
      'Give your work an outcome',
      'Grow your research skills',
      'Your next step counts',
    ])
      await page.getByText(text, { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'empty.png') });
    mode = 'loading';
    await refresh.click();
    await page
      .getByRole('status')
      .filter({ hasText: 'Refreshing your research overview' })
      .waitFor();
    assert.equal(await refresh.isDisabled(), true);
    await releaseResponse();
    await refresh.waitFor({ state: 'visible' });
    await ready();
    mode = 'missing-reference';
    await refresh.click();
    await page.getByText('Retry references', { exact: true }).waitFor();
    assert.equal(await page.locator('.activity-list li').count(), 5);
    mode = 'error';
    await refresh.click();
    await page.getByText('Showing the last confirmed overview.', { exact: false }).waitFor();
    assert.equal(await page.locator('[data-widget]').count(), 8);
    await page.goto('http://localhost:4200/app/dashboard');
    await page.getByText('Overview unavailable', { exact: true }).waitFor();
    mode = 'loading';
    await page.getByRole('button', { name: 'Retry dashboard' }).click();
    await page.getByRole('status').filter({ hasText: 'Loading your research overview' }).waitFor();
    await page.screenshot({ path: path.join(output, 'loading.png') });
    await releaseResponse();
    mode = 'live';
    await ready();
    await page.locator('[data-widget="meeting"] .meeting-title').click();
    await page.waitForURL((url) => /^\/app\/supervisor-meetings\/[a-f0-9]{24}$/.test(url.pathname));
    await page.goto('http://localhost:4200/app/dashboard');
    await ready();
    await page.evaluate(() => {
      globalThis.document.documentElement.style.fontSize = '200%';
    });
    assert.ok(
      await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      '200% text no horizontal overflow',
    );
    await page.evaluate(() => {
      globalThis.document.documentElement.style.removeProperty('font-size');
    });
    const after = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    assert.equal(digest(before.data), digest(after.data));
    assert.deepEqual(errors, []);
    assert.deepEqual(blockedWrites, []);
    assert.deepEqual(fixtureErrors, []);
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
    const report = {
      verifiedAt: new Date().toISOString(),
      cases,
      dataValues: 'PASS',
      states: [
        'populated',
        'empty',
        'loading',
        'error',
        'stale',
        'missing-reference',
        'preparation',
        'recorded-high',
      ],
      navigation: 'PASS',
      referenceRequests: planRequests.length,
      browserErrors: errors,
      researchRecordsUnchanged: true,
    };
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(
      'PASS: 14 theme/layout cases; populated/empty/loading/error/stale/reference/Preparation Camp states; authoritative values, navigation and research preservation.',
    );
  } finally {
    release?.();
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    // Revoke only this browser's synthetic session, including on a failed check.
    try {
      const csrf = await (await context.request.get('http://localhost:4200/api/auth/csrf')).json();
      if (csrf.csrfToken)
        await context.request.post('http://localhost:4200/api/auth/logout', {
          data: {},
          headers: {
            Origin: 'http://localhost:4200',
            'X-PhDQ-Auth': '1',
            'X-CSRF-Token': csrf.csrfToken,
          },
        });
    } catch {
      /* Browser may already be closed or signed out. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
