/* global document, innerWidth, matchMedia, getComputedStyle */
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend'),
  { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs')),
  { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
module.exports = async ({ origin, email, env, visualOnly = false }) => {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.match(env.AUTH_MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1/);
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(backend, '.artifacts/feature-9-2/appearance-acceptance');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  page.setDefaultTimeout(15000);
  const screenshotStyle =
    'pq-shell{height:auto!important;overflow:visible!important} pq-shell main{overflow:visible!important}.shell-body{flex:none!important}';
  const result = { checks: [], errors: [], validationRequests: 0, externalRequests: 0 };
  let count = 0;
  const record = (label) => {
    result.checks.push(label);
    console.log('PASS: ' + label);
  };
  await context.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) {
      result.externalRequests++;
      return route.abort();
    }
    assert.ok(++count < 420, 'bounded browser requests');
    if (
      req.method() === 'POST' &&
      url.pathname.endsWith('/roadmap/commands') &&
      req.postDataJSON()?.command?.type === 'validate-checkpoint'
    )
      result.validationRequests++;
    return route.continue();
  });
  page.on('pageerror', (e) => result.errors.push(e.message));
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    await page.waitForLoadState('networkidle');
    const get = async (p) => {
      const r = await context.request.get(origin + '/api/' + p);
      assert.equal(r.status(), 200);
      return r.json();
    };
    const view = () => get('roadmap/structure');
    let state;
    await page.goto(origin + '/app/roadmap');
    await page.locator('pq-adventure-map img').first().waitFor();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('pq-adventure-map img')].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
    );
    assert.equal(await page.locator('pq-level-marker').count(), 13);
    assert.equal(await page.locator('.defense-destination').count(), 1);
    assert.equal(await page.locator('.defense-destination button').count(), 0);
    assert.equal(await page.locator('path.path-line.defense-path').count(), 1);
    assert.equal(await page.locator('.adventure-paths path').count(), 13);
    assert.equal(await page.locator('.path-shadow, .path-glow').count(), 0);
    for (const d of await page
      .locator('.adventure-paths path')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('d'))))
      assert.doesNotMatch(d, /[LHQV]/);
    const firstMarker = page.locator('pq-level-marker button').first();
    await firstMarker.focus();
    await page.getByRole('tooltip').waitFor();
    assert.match(await page.getByRole('tooltip').innerText(), /^Level 0: .+Completed/);
    assert.doesNotMatch(await page.getByRole('tooltip').innerText(), /Open level/);
    await page.keyboard.press('Escape');
    await firstMarker.evaluate((button) => button.blur());
    record('permanent non-interactive connected summit and concise keyboard marker tooltip');
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await captureMap('adventure-desktop-' + theme + '.png');
      assert.ok(
        await page
          .locator('.map-landscape')
          .evaluate((e) =>
            getComputedStyle(e).backgroundImage.includes(
              'landscape-game-' + document.documentElement.dataset.theme + '.webp',
            ),
          ),
      );
    }
    await page
      .locator('.defense-destination')
      .screenshot({ path: path.join(out, 'defense-destination.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.adventure-world.mobile').waitFor();
    await page.locator('pq-level-marker').last().scrollIntoViewIfNeeded();
    assert.equal(await page.locator('pq-level-marker').last().isVisible(), true);
    await page.evaluate(() => {
      document.querySelector('main').scrollTop = 0;
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await captureMap('adventure-mobile-light.png');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(
      await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
      true,
    );
    record(
      'painted Camp/three-year map, linked markers, both themes, mobile and reduced-motion layout',
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    if (!visualOnly) {
      const locked = (await view()).levels[2];
      await page.getByRole('button', { name: 'Level 2: ' + locked.title, exact: true }).focus();
      await page.keyboard.press('Enter');
      const drawer = page.locator('.chapter-drawer[open]');
      await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      await drawer.locator('[data-checkpoint-id] > summary').click();
      const evidence = drawer.getByRole('textbox', {
        name: 'Evidence for ' + locked.checkpoints[0].title,
        exact: true,
      });
      const beforeCp = locked.checkpoints[0];
      for (const value of ['Synthetic reference note', 'Updated reference note', '']) {
        await evidence.fill(value);
        const saving = page.waitForResponse((r) => r.url().endsWith('/roadmap/commands'));
        await drawer.getByRole('button', { name: 'Save evidence', exact: true }).click();
        assert.equal((await saving).status(), 201);
        const saved = (await view()).levels.find((l) => l.id === locked.id).checkpoints[0];
        assert.deepEqual(saved, { ...beforeCp, evidence: value });
      }
      assert.equal(
        await drawer.getByRole('button', { name: 'Validate checkpoint', exact: true }).count(),
        0,
      );
      assert.equal(
        await drawer
          .locator('p')
          .filter({ hasText: /^Not validated$/ })
          .count(),
        0,
      );
      record(
        'locked-level evidence adds/edits/clears independently; no redundant status or validation action',
      );
      await drawer.getByRole('button', { name: 'Close level drawer', exact: true }).click();
      state = await view();
      const current = state.levels.find((l) => l.status === 'current');
      await page.getByRole('button', { name: 'Level 1: ' + current.title, exact: true }).click();
      await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      await drawer.locator('[data-checkpoint-id] > summary').click();
      const modal = page.locator('.level-confirmation[open]');
      await drawer.getByRole('button', { name: 'Validate checkpoint', exact: true }).click();
      await modal.getByRole('heading', { name: 'Validate checkpoint', exact: true }).waitFor();
      assert.equal(result.validationRequests, 0);
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      assert.equal((await view()).levels[1].checkpoints[0].completed, false);
      await drawer.getByRole('button', { name: 'Validate checkpoint', exact: true }).click();
      const validating = page.waitForResponse((r) => r.url().endsWith('/roadmap/commands'));
      await modal
        .getByRole('button', { name: 'Validate checkpoint', exact: true })
        .evaluate((b) => {
          b.click();
          b.click();
        });
      assert.equal((await validating).status(), 201);
      await modal.waitFor({ state: 'hidden' });
      assert.equal(result.validationRequests, 1);
      assert.equal((await view()).levels[1].checkpoints[0].completed, true);
      record(
        'checkpoint confirmation opening/cancel do not mutate; explicit duplicate activation submits once with no linked goals',
      );
      await drawer.getByRole('button', { name: 'Close level drawer', exact: true }).click();
      await page.getByRole('button', { name: 'Manage roadmap', exact: true }).focus();
      await page.keyboard.press('Enter');
      const first = page
        .locator('.management-level')
        .filter({ has: page.locator('summary strong').filter({ hasText: current.title }) });
      await first.locator(':scope > summary').click();
      const panel = page.locator('.inline-level-editor');
      await panel.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      const add = await panel
          .getByRole('button', { name: 'Add checkpoint', exact: true })
          .boundingBox(),
        progress = await panel
          .getByRole('heading', { name: 'Validated checkpoints', exact: true })
          .boundingBox();
      assert.ok(add.y + add.height <= progress.y);
      record('Add checkpoint sits above validated progress at the top right');
      await panel.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    } else {
      await page.getByRole('button', { name: 'Manage roadmap', exact: true }).focus();
      await page.keyboard.press('Enter');
      record('reuse passed evidence, confirmation and checkpoint-toolbar checks');
    }
    const appearance = page.getByLabel('Roadmap view', { exact: true });
    await appearance.waitFor();
    await page.waitForFunction(() => !document.querySelector('#map-appearance').disabled);
    const savingAppearance = page.waitForResponse(
      (r) =>
        r.url().endsWith('/notifications/preferences/map-appearance') &&
        r.request().method() === 'POST',
    );
    await appearance.selectOption('anime-adventure');
    assert.equal((await savingAppearance).status(), 201);
    await page.reload();
    await page.waitForFunction(
      () =>
        document.querySelector('#map-appearance')?.value === 'anime-adventure' &&
        !document.querySelector('#map-appearance').disabled,
    );
    await page.getByRole('link', { name: 'Back to roadmap', exact: true }).click();
    await page.locator('.adventure-world[data-appearance="anime-adventure"]').waitFor();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('pq-adventure-map img')].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
    );
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await captureMap('anime-desktop-' + theme + '.png');
      assert.ok(
        await page
          .locator('.map-landscape')
          .evaluate((e) =>
            getComputedStyle(e).backgroundImage.includes(
              'landscape-' + document.documentElement.dataset.theme + '.webp',
            ),
          ),
      );
    }
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('#map-appearance')?.disabled);
    const restoringAppearance = page.waitForResponse(
      (r) =>
        r.url().endsWith('/notifications/preferences/map-appearance') &&
        r.request().method() === 'POST',
    );
    await page.getByLabel('Roadmap view', { exact: true }).selectOption('fantasy-game');
    assert.equal((await restoringAppearance).status(), 201);
    await page.reload();
    await page.waitForFunction(
      () =>
        document.querySelector('#map-appearance')?.value === 'fantasy-game' &&
        !document.querySelector('#map-appearance').disabled,
    );
    record(
      'appearance preference persists after reload; Fantasy/Anime share the map and support both themes',
    );
    await page.getByRole('button', { name: 'Add year', exact: true }).click();
    const picker = page.locator('pq-roadmap-editor');
    await picker.getByRole('radio').first().waitFor({ state: 'attached' });
    await page.waitForFunction(() =>
      [...document.querySelectorAll('pq-island-style-picker img')].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
    );
    assert.equal(await picker.getByRole('radio').count(), 4);
    await picker
      .locator('dialog[open]')
      .screenshot({ path: path.join(out, 'island-picker-desktop-light.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await picker
      .locator('dialog[open]')
      .screenshot({ path: path.join(out, 'island-picker-mobile-light.png') });
    await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
    record('year picker and management previews reuse all four actual island assets');
    // Read-only layout fixtures: preserve auth scope headers and block every mutation.
    state = await view();
    const fixture = structuredClone(state),
      styles = ['watchtower', 'observatory', 'temple', 'fortress'];
    fixture.years = Array.from({ length: 6 }, (_, i) => ({
      id: randomUUID(),
      title:
        i === 2
          ? 'A long research year title covering methodology, research evidence and institutional review '
              .repeat(2)
              .slice(0, 160)
          : 'Research year ' + (i + 1),
      order: i + 1,
      islandStyle: styles[i % 4],
    }));
    let alias = 1;
    fixture.levels = [{ ...fixture.levels[0] }];
    for (let y = 0; y < 6; y++)
      for (let i = 0; i < [1, 0, 8, 3, 5, 2][y]; i++)
        fixture.levels.push({
          ...structuredClone(state.levels[1]),
          id: alias.toString(16).padStart(24, '0'),
          levelNumber: alias,
          displayNumber: alias++,
          yearId: fixture.years[y].id,
          yearNumber: y + 1,
          order: i + 1,
          title: 'Synthetic long level title '.repeat(6).slice(0, 160),
          status: y === 0 ? 'current' : 'locked',
          needsRevalidation: undefined,
        });
    fixture.levels[1].status = 'completed';
    fixture.levels[1].needsRevalidation = true;
    fixture.levels[2].status = 'current';
    await page.route('**/api/roadmap/structure', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: fixture });
    });
    await page.route('**/api/roadmap/commands', (route) => route.abort());
    await page.goto(origin + '/app/roadmap');
    await page
      .locator('pq-level-marker')
      .nth(fixture.levels.length - 1)
      .waitFor();
    assert.equal(await page.locator('.empty-island').count(), 1);
    assert.equal(await page.locator('pq-level-marker').count(), fixture.levels.length);
    assert.equal(await page.locator('.defense-destination').count(), 1);
    await assertBanners();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await captureMap('adventure-variable-mobile.png');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await assertBanners();
    await captureMap('adventure-variable-desktop.png');
    // Deadline visual states only: no dates or scheduling API/data are introduced.
    await page
      .locator('pq-level-marker button')
      .nth(1)
      .evaluate((b) => {
        b.dataset.deadline = 'overdue';
      });
    await page
      .locator('pq-level-marker button')
      .nth(2)
      .evaluate((b) => {
        b.dataset.deadline = 'upcoming';
      });
    await captureMap('marker-variants.png', 'pq-adventure-map');
    record(
      'variable/repeated styles, empty years, long titles, extra terrain tiers and presentational marker variants',
    );
    assert.equal(result.externalRequests, 0);
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
    result.requests = count;
  } catch (e) {
    result.status = 'FAIL';
    result.error = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    fs.writeFileSync(path.join(out, 'failure.html'), await page.content().catch(() => ''));
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(
      path.join(out, visualOnly ? 'browser-results-visual.json' : 'browser-results.json'),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  }
  async function captureMap(file, selector = 'pq-roadmap') {
    const style = await page.addStyleTag({ content: screenshotStyle });
    try {
      // Applying capture-only scroll styles changes container width. Let the real
      // ResizeObserver settle before freezing the screenshot (not during capture).
      await page.waitForFunction(() => {
        const world = document.querySelector('.adventure-world'),
          paths = document.querySelector('.adventure-paths');
        return Math.abs(world.clientWidth - paths.viewBox.baseVal.width) < 2;
      });
      await assertBanners();
      await page.locator(selector).screenshot({ path: path.join(out, file) });
    } finally {
      await style.evaluate((e) => e.remove());
    }
  }
  async function assertBanners() {
    const issues = await page.locator('.island-banner').evaluateAll((banners) =>
      banners.flatMap((banner) => {
        const text = banner.querySelector('div'),
          h = banner.querySelector('h2');
        const r = banner.getBoundingClientRect(),
          t = text.getBoundingClientRect(),
          title = h.getBoundingClientRect();
        return title.top < r.top + r.height * 0.14 ||
          title.bottom > r.bottom - r.height * 0.16 ||
          t.scrollWidth > r.width + 1
          ? [h.textContent]
          : [];
      }),
    );
    assert.deepEqual(issues, [], 'dynamic banner titles must fit their decorative signs');
    const overlap = await page.evaluate(() =>
      [...document.querySelectorAll('.island-banner')].some((b) => {
        const a = b.getBoundingClientRect();
        return [...document.querySelectorAll('.map-marker')].some((m) => {
          const r = m.getBoundingClientRect();
          return a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top;
        });
      }),
    );
    assert.equal(overlap, false, 'banners must not overlap marker targets');
  }
};

module.exports.fixture = () => {
  const file = {
    schemaVersion: 2,
    roadmapId: 'adventure-fixture',
    title: 'Synthetic adventure',
    years: [
      { id: 'discover', title: 'Discover & Define', islandStyle: 'watchtower' },
      { id: 'investigate', title: 'Design & Investigate', islandStyle: 'observatory' },
      { id: 'defend', title: 'Validate & Defend', islandStyle: 'temple' },
    ],
    levels: [
      {
        phase: 'preparation',
        yearId: null,
        title: 'Preparation Camp',
        description: 'Prepare your research journey.',
        objectives: ['Set up a working research environment.'],
        checkpoints: [{ id: 'ready', title: 'Ready to begin', required: true }],
      },
    ],
  };
  for (const year of file.years)
    for (let i = 0; i < 4; i++)
      file.levels.push({
        phase: 'research',
        yearId: year.id,
        title: year.title + ' · Stage ' + (i + 1),
        description: 'Synthetic research stage',
        objectives: ['Produce and review the planned research output.'],
        checkpoints: [{ id: 'evidence', title: 'Review research evidence', required: true }],
      });
  return file;
};
