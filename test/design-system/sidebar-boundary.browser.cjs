const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const output = path.resolve('.artifacts/feature-3.13/review-01/sidebar-boundary');
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function main() {
  const config = configuration();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find((file) => fs.existsSync(file));
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const page = await context.newPage(),
    errors = [],
    writes = [],
    measurements = [];
  const settle = () => page.waitForTimeout(120);
  try {
    fs.mkdirSync(output, { recursive: true });
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('**/*', (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== 'http://localhost:4200') return route.abort('blockedbyclient');
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
      ) {
        writes.push(url.pathname);
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    await page.goto('http://localhost:4200/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    await page.getByRole('button', { name: /Total XP:/ }).waitFor();
    const before = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    const control = page.locator('.collapse-button');
    const geometry = async () => {
      const result = await control.evaluate((el) => {
        const button = el.getBoundingClientRect(),
          sidebar = el.closest('.sidebar').getBoundingClientRect();
        const header = globalThis.document.querySelector('.topbar').getBoundingClientRect();
        const style = globalThis.getComputedStyle(el, '::before');
        return {
          center: button.x + button.width / 2,
          border: sidebar.right - 0.5,
          top: button.y - header.bottom,
          target: [button.width, button.height],
          face: [style.width, style.height],
          outsideScroll: !globalThis.document.querySelector('.sidebar-scroll').contains(el),
          left: button.x,
          right: button.right,
          y: button.y + button.height / 2,
        };
      });
      assert.ok(Math.abs(result.center - result.border) < 0.1, 'Centered precisely on border');
      assert.deepEqual(result.target, [44, 44]);
      assert.deepEqual(result.face, ['26px', '26px']);
      assert.equal(result.top, 4);
      assert.equal(result.outsideScroll, true);
      assert.ok(result.left < result.border && result.right > result.border);
      assert.equal(await page.locator('.sidebar-bottom').count(), 0);
      return result;
    };
    for (const [width, height] of [
      [1280, 600],
      [1366, 650],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      for (const theme of ['dark', 'light']) {
        const toggle = page.getByRole('switch', { name: 'Dark theme' });
        if (((await toggle.getAttribute('aria-checked')) === 'true') !== (theme === 'dark'))
          await toggle.click();
        await settle();
        for (const collapsed of [false, true]) {
          const g = await geometry();
          assert.equal(await control.getAttribute('aria-expanded'), String(!collapsed));
          assert.equal(
            await control.getAttribute('aria-label'),
            collapsed ? 'Expand sidebar' : 'Collapse sidebar',
          );
          measurements.push({ width, height, theme, collapsed, ...g });
          if (width === 1280) {
            await page.evaluate(() => globalThis.document.activeElement.blur());
            await page.screenshot({
              path: path.join(output, `${theme}-${collapsed ? 'collapsed' : 'expanded'}.png`),
            });
          }
          // Exercise both the main-content half and the sidebar half of the target.
          await page.mouse.click(g.border + (collapsed ? -18 : 18), g.y);
          await settle();
        }
      }
    }
    await page.locator('.sidebar a[aria-label="Dashboard"]').focus();
    await control.focus();
    await page.getByRole('tooltip', { name: 'Collapse sidebar', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await settle();
    assert.equal(await control.getAttribute('aria-label'), 'Expand sidebar');
    await page.keyboard.press('Space');
    await settle();
    assert.equal(await control.getAttribute('aria-label'), 'Collapse sidebar');
    await page.setViewportSize({ width: 1280, height: 400 });
    await settle();
    const anchored = await geometry();
    await page.locator('.sidebar-scroll').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.locator('main').evaluate((el) => {
      el.scrollTop = 200;
    });
    await settle();
    assert.equal((await geometry()).y, anchored.y, 'Scrolling cannot move the control');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      globalThis.document.documentElement.style.fontSize = '200%';
    });
    await settle();
    await geometry();
    await page.evaluate(() => {
      globalThis.document.documentElement.style.removeProperty('font-size');
    });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await settle();
      assert.equal(await control.isVisible(), false);
      const open = page.getByRole('button', { name: 'Open navigation', exact: true });
      await open.click();
      await settle();
      assert.equal(
        await page
          .locator('.drawer-close')
          .evaluate((el) => el === globalThis.document.activeElement),
        true,
      );
      await page.keyboard.press('Escape');
      await settle();
      assert.equal(await open.evaluate((el) => el === globalThis.document.activeElement), true);
    }
    const after = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    assert.equal(digest(after.data), digest(before.data));
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          measurements,
          keyboard: 'PASS',
          scrolling: 'PASS',
          textScaling: 'PASS',
          mobile: 'PASS',
          errors,
          researchRecordsUnchanged: true,
        },
        null,
        2,
      ),
    );
    console.log(
      'PASS: 12 desktop theme/state alignments, both target halves, keyboard/tooltip, scrolling, 200% text and mobile. Research unchanged.',
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
