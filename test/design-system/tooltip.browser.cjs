const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve('.artifacts/feature-3.13/review-05a/refinements/shared-tooltip');
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function main() {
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
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 } });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [],
    writes = [],
    cases = [];
  const tips = page.locator('[role="tooltip"]:popover-open');
  const days = page.locator('.chart-day');
  const outside = async () => {
    await page.mouse.move(600, 10);
    await page.waitForTimeout(160);
  };
  const chart = async () => {
    await page.evaluate(() => globalThis.document.activeElement.blur());
    await outside();
    await days
      .first()
      .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(180);
  };
  const point = async (index) => {
    const box = await days.nth(index).boundingBox();
    assert.ok(box, 'Chart day is rendered');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  };
  const single = async (index) => {
    assert.equal(await tips.count(), 1, 'Exactly one tooltip is visible');
    assert.equal(await tips.innerText(), await days.nth(index).getAttribute('aria-label'));
    const box = await tips.boundingBox(),
      viewport = page.viewportSize();
    assert.ok(box.x >= 7 && box.y >= 7, 'Tooltip respects top/left viewport gutter');
    assert.ok(
      box.x + box.width <= viewport.width - 7 && box.y + box.height <= viewport.height - 7,
      'Tooltip respects bottom/right viewport gutter',
    );
  };
  const check = async (name, run) => {
    try {
      await run();
      cases.push(name);
    } catch (error) {
      throw new Error(`${name}: ${String(error.message).split('\n')[0]}`, { cause: error });
    }
  };
  try {
    fs.mkdirSync(output, { recursive: true });
    page.on('pageerror', () => errors.push('Browser runtime error'));
    await context.route('**/*', (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== origin) return route.abort('blockedbyclient');
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
      ) {
        writes.push(url.pathname);
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    await page.goto(`${origin}/login`);
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    await days.first().waitFor();
    assert.equal(await days.count(), 7);
    const before = await (await context.request.get(`${origin}/api/backup/export`)).json();
    await page.evaluate(() => {
      globalThis.tooltipPeak = 0;
      const sample = () => {
        globalThis.tooltipPeak = Math.max(
          globalThis.tooltipPeak,
          globalThis.document.querySelectorAll('[role="tooltip"]:popover-open').length,
        );
        globalThis.tooltipFrame = globalThis.requestAnimationFrame(sample);
      };
      sample();
    });
    for (const theme of ['dark', 'light']) {
      const toggle = page.getByRole('switch', { name: 'Dark theme' });
      if (((await toggle.getAttribute('aria-checked')) === 'true') !== (theme === 'dark'))
        await toggle.click();
      await chart();
      await check(`${theme}: cold rapid sweep cancels pending opens`, async () => {
        for (let i = 0; i < 7; i++) {
          await point(i);
          await page.waitForTimeout(25);
        }
        await outside();
        await page.waitForTimeout(400);
        assert.equal(await tips.count(), 0, 'No stale delayed tooltip after leaving');
      });
      await check(`${theme}: immediate seven-day handoff and viewport bounds`, async () => {
        await point(0);
        await page.waitForTimeout(340);
        await single(0);
        for (const i of [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]) {
          await point(i);
          await single(i);
        }
        await page.screenshot({ path: path.join(output, `${theme}.png`) });
        await outside();
        await page.waitForTimeout(350);
        assert.equal(await tips.count(), 0);
      });
      await check(`${theme}: hoverable content and Escape`, async () => {
        await point(3);
        await page.waitForTimeout(340);
        await single(3);
        const box = await tips.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(180);
        await single(3);
        await page.keyboard.press('Escape');
        assert.equal(await tips.count(), 0);
        await page.waitForTimeout(350);
        assert.equal(await tips.count(), 0);
        await outside();
      });
      await check(
        `${theme}: scrolling dismisses visible and pending pointer tooltips`,
        async () => {
          for (const wait of [340, 25]) {
            await chart();
            await point(2);
            await page.waitForTimeout(wait);
            await page
              .locator('main')
              .evaluate((el) => el.scrollBy({ top: 30, behavior: 'instant' }));
            await page.waitForTimeout(360);
            assert.equal(await tips.count(), 0);
          }
        },
      );
      await check(`${theme}: keyboard ownership, Escape and descriptions`, async () => {
        await outside();
        const control = page.locator('.collapse-button');
        await page.locator('.sidebar a[aria-label="Dashboard"]').focus();
        await control.focus();
        assert.equal(await tips.count(), 1);
        assert.equal(await tips.innerText(), 'Collapse sidebar');
        await page.keyboard.press('Escape');
        assert.equal(await tips.count(), 0);
        assert.equal(
          await control.evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        await page.keyboard.press('Enter');
        await page.waitForTimeout(180);
        const goals = page.locator('.sidebar a[aria-label="Goals"]');
        await goals.evaluate((el) => el.setAttribute('aria-describedby', 'existing-description'));
        await goals.focus();
        assert.equal(await tips.innerText(), 'Goals');
        await goals.evaluate((el) =>
          el.setAttribute(
            'aria-describedby',
            el.getAttribute('aria-describedby') + ' added-description',
          ),
        );
        await page.keyboard.press('Tab');
        assert.equal(await tips.count(), 1);
        assert.equal(await tips.innerText(), 'Roadmap');
        assert.equal(
          await goals.getAttribute('aria-describedby'),
          'existing-description added-description',
        );
        await goals.evaluate((el) => el.removeAttribute('aria-describedby'));
        await page.locator('main').evaluate((el) => el.scrollBy({ top: 10, behavior: 'instant' }));
        await page.waitForTimeout(160);
        assert.equal(
          await tips.count(),
          0,
          'Scrolling dismisses focused tooltips without moving keyboard focus',
        );
        await control.focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(180);
        await page.evaluate(() => globalThis.document.activeElement.blur());
        assert.equal(await tips.count(), 0);
      });
      await check(`${theme}: keyboard daily values remain accessible`, async () => {
        const summary = page.locator('.chart-data summary');
        await summary.focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('.chart-data table').isVisible(), true);
        assert.equal(await page.locator('.chart-data tbody tr').count(), 7);
        assert.equal(
          await page.locator('.chart-data caption').innerText(),
          'Daily workload in minutes',
        );
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.chart-data table').isVisible(), true);
        await page.keyboard.press('Enter');
      });
      await check(`${theme}: mobile viewport positioning`, async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        await chart();
        for (const i of [0, 6]) {
          await point(i);
          await page.waitForTimeout(340);
          await single(i);
        }
        await outside();
        await page.setViewportSize({ width: 1366, height: 650 });
        await chart();
      });
    }
    await check('destruction cancels pending tooltip', async () => {
      await point(1);
      await page.waitForTimeout(25);
      await page.locator('.sidebar a[aria-label="Goals"]').click();
      await page.waitForURL('**/app/goals');
      await page.waitForTimeout(400);
      assert.equal(await tips.count(), 0);
    });
    const peak = await page.evaluate(() => {
      globalThis.cancelAnimationFrame(globalThis.tooltipFrame);
      return globalThis.tooltipPeak;
    });
    assert.equal(peak, 1, 'No frame contains overlapping tooltips');
    const after = await (await context.request.get(`${origin}/api/backup/export`)).json();
    assert.equal(digest(after.data), digest(before.data), 'Research unchanged');
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          cases,
          peakVisibleTooltips: peak,
          researchRecordsUnchanged: true,
          errors,
          blockedWrites: writes,
        },
        null,
        2,
      ),
    );
    console.log(
      `PASS: ${cases.length} focused tooltip cases; peak one visible; research unchanged.`,
    );
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    try {
      const csrf = await (await context.request.get(`${origin}/api/auth/csrf`)).json();
      if (csrf.csrfToken)
        await context.request.post(`${origin}/api/auth/logout`, {
          data: {},
          headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
        });
    } catch {
      /* Only this synthetic browser session is revoked. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
