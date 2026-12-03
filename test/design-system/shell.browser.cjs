const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const output = path.resolve('.artifacts/feature-3.13/review-01/final-refinements/after');
const wait = async (page) => {
  await page.waitForTimeout(220);
};
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function main() {
  fs.mkdirSync(output, { recursive: true });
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
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage(),
    errors = [],
    blockedWrites = [],
    checks = [];
  let timer = false;
  const contrasts = [];
  const density = [];
  try {
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('**/*', async (route) => {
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
      if (timer && url.pathname === '/api/focus-sessions/current')
        return route.fulfill({
          response: await route.fetch(),
          json: {
            sessionId: '11111111-1111-4111-8111-111111111111',
            state: 'paused',
            mode: 'stopwatch',
            kind: 'focus',
            editVersion: '11111111-1111-4111-8111-111111111112',
            targetSeconds: null,
            taskTitle: 'Synthetic timer display — research notes',
            taskRef: null,
            confirmedMilliseconds: 900000,
            elapsedMilliseconds: 900000,
            focusedSeconds: 900,
            startedAt: new Date(Date.now() - 900000).toISOString(),
            endedAt: null,
            serverNow: new Date().toISOString(),
            leaseUntil: null,
            activityUntil: null,
            ownerId: null,
            ownerToken: null,
            heartbeatSequence: 0,
            recovered: false,
            timerPolicy: 'manual',
            appliedAt: null,
            appliedMinutes: 0,
            completionType: null,
          },
        });
      return route.continue();
    });
    await page.goto('http://localhost:4200/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    await page.getByRole('button', { name: /Total XP: 315/ }).waitFor();
    const before = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    const bounds = async (locator) => {
      const box = await locator.boundingBox();
      assert.ok(box);
      const viewport = page.viewportSize();
      assert.ok(
        box.x >= -1 &&
          box.y >= -1 &&
          box.x + box.width <= viewport.width + 1 &&
          box.y + box.height <= viewport.height + 1,
        'Visible overlay/control stays inside viewport: ' + JSON.stringify(box),
      );
    };
    for (const [width, height] of [
      [1280, 600],
      [1366, 650],
      [1440, 900],
      [1024, 768],
      [390, 844],
      [320, 740],
    ]) {
      for (const theme of ['dark', 'light']) {
        await page.setViewportSize({ width, height });
        const themeSwitch = page.getByRole('switch', { name: 'Dark theme' });
        if (((await themeSwitch.getAttribute('aria-checked')) === 'true') !== (theme === 'dark'))
          await themeSwitch.click();
        await wait(page);
        assert.equal(
          await page.evaluate(() => globalThis.document.documentElement.dataset.theme),
          theme,
        );
        assert.ok(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
          ),
        );
        if (width === 1440 && height === 900) {
          const values = await page.evaluate(() => {
            const sample = globalThis.document.createElement('span');
            globalThis.document.body.append(sample);
            const color = (token) => {
              sample.style.color = `var(${token})`;
              return globalThis
                .getComputedStyle(sample)
                .color.match(/[\d.]+/g)
                .slice(0, 3)
                .map(Number);
            };
            const luminance = (rgb) =>
              rgb
                .map((v) => {
                  const c = v / 255;
                  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                })
                .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
            const pairs = ['--text', '--muted', '--primary-text', '--warning', '--error'].map(
              (fg) => [fg, '--surface'],
            );
            pairs.push(
              ['--on-primary', '--button-primary'],
              ['--on-primary', '--button-destructive'],
            );
            const result = pairs.map(([fg, bg]) => {
              const a = luminance(color(fg)),
                b = luminance(color(bg));
              return { fg, bg, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
            });
            sample.remove();
            return result;
          });
          assert.ok(
            values.every((value) => value.ratio >= 4.5),
            theme + ' text contrast ' + JSON.stringify(values),
          );
          contrasts.push({ theme, values });
        }
        for (const name of [/Streak:/, /Total XP:/, /Player level/]) {
          const trigger = page.getByRole('button', { name });
          await bounds(trigger);
          await trigger.click();
          await page.locator('#player-details:popover-open').waitFor();
          await wait(page);
          await bounds(page.locator('#player-details'));
          assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
          await page.keyboard.press('Escape');
          assert.equal(
            await trigger.evaluate((el) => el === globalThis.document.activeElement),
            true,
          );
        }
        await page.getByRole('button', { name: 'Open account menu' }).click();
        await page.getByRole('menu', { name: 'Account', exact: true }).waitFor();
        await bounds(page.locator('#account-actions'));
        await page.keyboard.press('End');
        assert.equal(
          await page
            .getByRole('menuitem', { name: 'Sign out' })
            .evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        await page.keyboard.press('Home');
        assert.equal(
          await page
            .getByRole('menuitem', { name: 'Manage account' })
            .evaluate((el) => el === globalThis.document.activeElement),
          true,
        );
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Quick create', exact: true }).click();
        await page.getByRole('menu', { name: 'Quick create actions' }).waitFor();
        await bounds(page.locator('#quick-create-actions'));
        await page.keyboard.press('Escape');
        if (width <= 760) {
          assert.equal(await page.locator('.breadcrumb').isVisible(), false);
          const open = page.getByRole('button', { name: 'Open navigation', exact: true });
          await open.click();
          await wait(page);
          assert.equal(
            await page
              .locator('.drawer-close')
              .evaluate((el) => el === globalThis.document.activeElement),
            true,
          );
          await page.locator('.utility-navigation a').last().focus();
          await page.keyboard.press('Tab');
          assert.equal(
            await page
              .locator('.drawer-close')
              .evaluate((el) => el === globalThis.document.activeElement),
            true,
          );
          await page.keyboard.press('Escape');
          await wait(page);
          assert.equal(await open.evaluate((el) => el === globalThis.document.activeElement), true);
          assert.equal(await page.locator('.sidebar').getAttribute('inert'), '');
        } else {
          assert.equal(await page.locator('.sidebar nav[aria-label="Research"] a').count(), 4);
          await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
          await wait(page);
          const goals = page.locator('.sidebar a[aria-label="Goals"]');
          await goals.focus();
          await page.getByRole('tooltip', { name: 'Goals', exact: true }).waitFor();
          await bounds(page.getByRole('tooltip', { name: 'Goals', exact: true }));
          await page.keyboard.press('Escape');
          await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
          await wait(page);
          const scroll = await page
            .locator('.sidebar-scroll')
            .evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight }));
          assert.ok(
            scroll.scroll <= scroll.height + 1,
            'All normal desktop navigation fits without scrolling',
          );
          const header = await page.locator('.topbar').boundingBox();
          assert.ok(header.height >= 56 && header.height <= 64, 'Normal desktop header is 56–64px');
          const collapse = page.getByRole('button', { name: 'Collapse sidebar', exact: true });
          const collapseBox = await collapse.boundingBox();
          assert.equal(collapseBox.width, 32);
          assert.equal((await collapse.innerText()).trim(), '');
          await page.locator('.sidebar a[aria-label="Dashboard"]').focus();
          await collapse.focus();
          await page.getByRole('tooltip', { name: 'Collapse sidebar', exact: true }).waitFor();
          await page.keyboard.press('Escape');
          assert.ok(
            await page
              .locator('.sidebar .nav-text')
              .evaluateAll((elements) =>
                elements.every(
                  (el) =>
                    el.scrollWidth <= el.clientWidth + 1 &&
                    el.clientHeight <= parseFloat(globalThis.getComputedStyle(el).lineHeight) + 1,
                ),
              ),
            'Desktop labels remain single-line and unclipped',
          );
          const scrollbar = await page.locator('main').evaluate((el) => ({
            width: globalThis.getComputedStyle(el, '::-webkit-scrollbar').width,
            overflow: globalThis.getComputedStyle(el).overflowY,
            thumb: globalThis.getComputedStyle(el, '::-webkit-scrollbar-thumb').backgroundColor,
          }));
          assert.equal(scrollbar.width, '8px');
          assert.equal(scrollbar.overflow, 'auto');
          const sidebar = await page.locator('.sidebar').boundingBox();
          if (width <= 1366) assert.ok(sidebar.width <= 208);
          density.push({
            width,
            height,
            theme,
            headerHeight: header.height,
            sidebarWidth: sidebar.width,
            navigationHeight: scroll.height,
            navigationContentHeight: scroll.scroll,
            scrollbar,
          });
        }
        await page.screenshot({ path: path.join(output, `shell-${theme}-${width}x${height}.png`) });
        checks.push(
          `${width}x${height} ${theme}: layout, popovers, menus, focus and navigation PASS`,
        );
      }
    }
    await page.setViewportSize({ width: 1280, height: 400 });
    await wait(page);
    const constrained = await page
      .locator('.sidebar-scroll')
      .evaluate((el) => ({ height: el.clientHeight, content: el.scrollHeight }));
    assert.ok(
      constrained.content > constrained.height,
      'Genuinely constrained height retains overflow',
    );
    await page.locator('.utility-navigation a').last().focus();
    await bounds(page.locator('.utility-navigation a').last());
    await bounds(page.getByRole('button', { name: 'Collapse sidebar', exact: true }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await wait(page);
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
    await wait(page);
    await page.screenshot({ path: path.join(output, 'sidebar-collapsed.png') });
    await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
    await page.locator('.sidebar a[aria-label="Goals"]').click();
    await page.waitForURL('**/app/goals');
    const rowTrigger = page.locator('pq-action-menu').first().getByRole('button').first();
    await rowTrigger.click();
    await page.locator('pq-action-menu .action-menu:popover-open').waitFor();
    await page.keyboard.press('End');
    await page.keyboard.press('Escape');
    assert.equal(await rowTrigger.evaluate((el) => el === globalThis.document.activeElement), true);
    await page.locator('.sidebar a[aria-label="Dashboard"]').click();
    await page.waitForURL('**/app/dashboard');
    for (const [name, file] of [
      [/Streak:/, 'streak'],
      [/Total XP:/, 'xp'],
      [/Player level/, 'level'],
      ['Open account menu', 'account'],
    ]) {
      await page.getByRole('button', { name, exact: typeof name === 'string' }).click();
      await wait(page);
      await page.screenshot({ path: path.join(output, `popover-${file}.png`) });
      await page.keyboard.press('Escape');
    }
    checks.push('Shared row menu keyboard behavior PASS');
    await page.getByRole('button', { name: 'Quick create', exact: true }).click();
    await page.getByRole('menuitem', { name: /New task/ }).click();
    await page.locator('dialog.planning-dialog[open]').waitFor();
    await page
      .locator('dialog.planning-dialog')
      .getByRole('button', { name: 'Cancel', exact: true })
      .first()
      .click();
    await page.locator('dialog.planning-dialog[open]').waitFor({ state: 'hidden' });
    checks.push('Quick create opens existing editor without saving PASS');
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Manage account' }).click();
    await page.waitForURL('**/app/account');
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Journey setup' }).click();
    await page.waitForURL('**/app/setup');
    await page.goto('http://localhost:4200/app/dashboard');
    await page.getByRole('button', { name: /Total XP: 315/ }).waitFor();
    timer = true;
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')));
    await page.getByRole('link', { name: 'Return to active focus timer' }).waitFor();
    for (const width of [1280, 1366, 1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await wait(page);
      await bounds(page.getByRole('link', { name: 'Return to active focus timer' }));
      assert.ok(
        (
          await page.getByRole('link', { name: 'Return to active focus timer' }).innerText()
        ).includes('15:00'),
      );
    }
    await page.screenshot({ path: path.join(output, 'mobile-active-timer.png') });
    await page.getByRole('link', { name: 'Return to active focus timer' }).click();
    await page.waitForURL('**/app/focus');
    timer = false;
    await page.goto('http://localhost:4200/app/dashboard');
    await wait(page);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => {
        globalThis.document.documentElement.style.fontSize = '200%';
      });
      await wait(page);
      for (const name of [
        /Streak:/,
        /Total XP:/,
        /Player level/,
        'Quick create',
        'Open account menu',
      ])
        await bounds(page.getByRole('button', { name, exact: typeof name === 'string' }));
      assert.ok(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
        ),
      );
      await page.screenshot({ path: path.join(output, `text-200-${width}.png`) });
      await page.evaluate(() => {
        globalThis.document.documentElement.style.removeProperty('font-size');
      });
    }
    checks.push('200% shell text scaling and representative text contrast in both themes PASS');
    await page.setViewportSize({ width: 1280, height: 600 });
    await wait(page);
    await page.locator('main').hover();
    await page.mouse.wheel(0, 300);
    await wait(page);
    assert.ok(
      await page.locator('main').evaluate((el) => el.scrollTop > 0),
      'Native wheel scrolling remains available',
    );
    await page.screenshot({ path: path.join(output, 'chrome-scrollbar.png') });
    await page.getByRole('button', { name: /Streak:/ }).click();
    await page.mouse.click(page.viewportSize().width - 12, page.viewportSize().height - 12);
    assert.equal(
      await page.locator('#player-details').evaluate((el) => el.matches(':popover-open')),
      false,
    );
    checks.push('Outside-click dismissal PASS');
    const after = await (
      await context.request.get('http://localhost:4200/api/backup/export')
    ).json();
    assert.equal(
      digest(after.data),
      digest(before.data),
      'All synthetic research records unchanged',
    );
    assert.deepEqual(blockedWrites, []);
    assert.deepEqual(errors, []);
    checks.push(
      'Timer display/return navigation PASS (browser-only fixture; no timer persisted)',
      'Research fingerprint unchanged PASS',
    );
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
    checks.push('Account navigation and normal sign out PASS');
    const report = {
      checkedAt: new Date().toISOString(),
      checks,
      browserErrors: errors,
      researchMutations: blockedWrites,
      productionAccess: false,
      researchRecordsModified: false,
      representativeContrast: contrasts,
      density,
      installedChrome: !!chrome,
      browserVersion: browser.version(),
    };
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(
      JSON.stringify(
        {
          checks: checks.length,
          viewportThemeCases: 12,
          browserErrors: errors.length,
          researchRecordsUnchanged: true,
          blockedResearchWrites: blockedWrites.length,
          minimumRepresentativeTextContrast: Math.min(
            ...contrasts.flatMap((row) => row.values.map((value) => value.ratio)),
          ),
          evidence: path.join(output, 'verification.json'),
        },
        null,
        2,
      ),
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
