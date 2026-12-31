/* global document, innerWidth */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
module.exports = async ({ origin, email, env }) => {
  assert.equal(env.APP_RUNTIME_MODE, 'auth-test');
  assert.match(env.AUTH_MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1/);
  assert.ok(!env.AUTH_RESEND_API_KEY);
  const out = path.join(
    backend,
    '.artifacts/feature-9-3',
    process.argv.includes('--visual-corrections') ? 'visual-corrections' : '',
  );
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser(),
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  const result = { checks: [], errors: [], requests: 0 };
  const record = (s) => {
    result.checks.push(s);
    console.log('PASS: ' + s);
  };
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return route.abort();
    assert.ok(++result.requests < 450);
    return route.continue();
  });
  const get = async (p) => {
    const r = await context.request.get(origin + '/api/' + p);
    assert.equal(r.status(), 200);
    return r.json();
  };
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const save = async (action) => {
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/roadmap/commands') && r.request().method() === 'POST',
    );
    await action();
    assert.equal((await response).status(), 201);
  };
  const appearance = async (value) => {
    await page.waitForFunction(() => {
      const e = document.querySelector('#map-appearance');
      return !!e && !e.disabled;
    });
    if ((await page.getByLabel('Roadmap view', { exact: true }).inputValue()) !== value) {
      const r = page.waitForResponse(
        (r) => r.url().endsWith('/preferences/map-appearance') && r.request().method() === 'POST',
      );
      await page.getByLabel('Roadmap view', { exact: true }).selectOption(value);
      assert.equal((await r).status(), 201);
    }
    await page.waitForFunction(
      (v) =>
        v === 'normal'
          ? !!document.querySelector('.normal-roadmap')
          : document.querySelector('.adventure-world')?.dataset.appearance === v,
      value,
    );
  };
  const capture = async (name) => {
    const style = await page.addStyleTag({
      content:
        'pq-shell{height:auto!important;overflow:visible!important}pq-shell main{overflow:visible!important}.shell-body{flex:none!important}',
    });
    try {
      if (await page.locator('pq-adventure-map').count())
        await page.waitForFunction(() => {
          const w = document.querySelector('.adventure-world'),
            p = document.querySelector('.adventure-paths');
          return (
            Math.abs(w.clientWidth - p.viewBox.baseVal.width) < 2 &&
            [...w.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0)
          );
        });
      await page.evaluate(() => {
        if (document.scrollingElement) document.scrollingElement.scrollLeft = 0;
        document.querySelectorAll('main,.shell-body').forEach((e) => (e.scrollLeft = 0));
      });
      await page.locator('pq-roadmap').screenshot({ path: path.join(out, name + '.png') });
    } finally {
      await style.evaluate((s) => s.remove());
    }
  };
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    await page.waitForLoadState('networkidle');
    await page.goto(origin + '/app/roadmap');
    await page.locator('pq-adventure-map').waitFor();
    const initial = await get('roadmap/structure'),
      current = initial.levels.find((l) => l.status === 'current');
    if (process.argv.includes('--visual-corrections')) {
      await appearance('normal');
      assert.equal(await page.locator('.camp-chapter.completed').count(), 1);
      assert.equal(await page.locator('.year-card').count(), initial.years.length);
      assert.equal(await page.locator('.level.current .level-circle').count(), 1);
      assert.ok((await page.locator('.level.locked .level-circle').count()) > 0);
      assert.ok(
        (await page.locator('.chapter-copy').first().innerText()).includes('checkpoints validated'),
      );
      assert.equal(await page.locator('.level.current .deadline-overdue').count(), 1);
      const node = page.getByRole('button', { name: 'Level 1: ' + current.title, exact: true });
      await node.click();
      await page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: current.title, exact: true }) })
        .waitFor();
      await page.getByRole('button', { name: 'Close level drawer', exact: true }).click();
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await capture('corrected-normal-' + theme);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      await capture('corrected-normal-mobile');
      await page.setViewportSize({ width: 1440, height: 1000 });
      record(
        'Historical Camp/year/node presentation, status classes, checkpoint progress and current drawer actions restored',
      );
      await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
      await page.getByRole('heading', { name: 'Manage roadmap', exact: true }).waitFor();
      const form = page.locator('.defense-target-section');
      await form.getByLabel('PhD Defense target date', { exact: true }).fill(day(40));
      assert.deepEqual(
        (await form.locator('.defense-date-actions button').allTextContents()).map((s) => s.trim()),
        ['Cancel', 'Save changes'],
      );
      await form.getByRole('button', { name: 'Cancel', exact: true }).click();
      assert.equal((await get('roadmap/structure')).defenseTargetDate, initial.defenseTargetDate);
      await form.getByRole('button', { name: 'Clear date', exact: true }).click();
      await save(() => form.getByRole('button', { name: 'Save changes', exact: true }).click());
      assert.equal((await get('roadmap/structure')).defenseTargetDate, null);
      await form
        .getByLabel('PhD Defense target date', { exact: true })
        .fill(initial.defenseTargetDate);
      await save(() => form.getByRole('button', { name: 'Save changes', exact: true }).click());
      const spacing = await page.evaluate(() => {
        const form = document.querySelector('.defense-target-section').getBoundingClientRect();
        const camp = document.querySelector('.management-tree').getBoundingClientRect();
        return camp.top - form.bottom;
      });
      assert.ok(spacing >= 23, 'Standard 24px space before Preparation Camp');
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await form.getByLabel('PhD Defense target date', { exact: true }).fill(day(41));
        await capture('corrected-management-' + theme);
        await form.getByRole('button', { name: 'Cancel', exact: true }).click();
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await form.getByLabel('PhD Defense target date', { exact: true }).fill(day(42));
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      await capture('corrected-management-mobile');
      await form.getByRole('button', { name: 'Cancel', exact: true }).click();
      const after = await get('roadmap/structure');
      assert.deepEqual(after.levels, initial.levels);
      assert.equal(after.defenseTargetDate, initial.defenseTargetDate);
      record(
        'Defense form spacing, clear/save/cancel, responsive themes and research-state preservation passed',
      );
      assert.deepEqual(result.errors, []);
      result.status = 'PASS';
      return;
    }
    const marker = page.getByRole('button', { name: 'Level 1: ' + current.title, exact: true });
    await marker.focus();
    await page.getByRole('tooltip').waitFor();
    assert.match(await page.getByRole('tooltip').innerText(), /Due .*Overdue/);
    await page.keyboard.press('Escape');
    assert.equal(await marker.getAttribute('data-status'), 'current');
    assert.equal(await marker.getAttribute('data-deadline'), 'overdue');
    await page.getByRole('button', { name: 'Manage roadmap', exact: true }).click();
    await page.getByRole('heading', { name: 'Manage roadmap', exact: true }).waitFor();
    assert.equal(await page.getByLabel('Roadmap view', { exact: true }).count(), 0);
    const row = page
      .locator('.management-level')
      .filter({ has: page.locator('summary strong').filter({ hasText: current.title }) });
    await row.locator(':scope > summary').click();
    const panel = page.locator('.inline-level-editor');
    await panel.getByRole('button', { name: 'Edit level', exact: true }).click();
    await panel.getByLabel('Due date', { exact: true }).fill(day(12));
    await save(() => panel.getByRole('button', { name: 'Save changes', exact: true }).click());
    assert.equal(
      (await get('roadmap/structure')).levels.find((l) => l.id === current.id).targetDate,
      day(12),
    );
    await panel.getByRole('button', { name: 'Edit level', exact: true }).click();
    await panel.getByLabel('Due date', { exact: true }).fill('');
    await save(() => panel.getByRole('button', { name: 'Save changes', exact: true }).click());
    assert.equal(
      (await get('roadmap/structure')).levels.find((l) => l.id === current.id).targetDate,
      null,
    );
    await panel.getByRole('button', { name: 'Edit level', exact: true }).click();
    await panel.getByLabel('Due date', { exact: true }).fill(day(-1));
    await save(() => panel.getByRole('button', { name: 'Save changes', exact: true }).click());
    await panel.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    await page.getByLabel('PhD Defense target date', { exact: true }).fill(day(50));
    await save(() => page.getByRole('button', { name: 'Save changes', exact: true }).click());
    await page.reload();
    assert.equal(
      await page.getByLabel('PhD Defense target date', { exact: true }).inputValue(),
      day(50),
    );
    await page.getByRole('button', { name: 'Clear date', exact: true }).click();
    await save(() => page.getByRole('button', { name: 'Save changes', exact: true }).click());
    assert.equal((await get('roadmap/structure')).defenseTargetDate, null);
    await page.getByLabel('PhD Defense target date', { exact: true }).fill(day(50));
    await save(() => page.getByRole('button', { name: 'Save changes', exact: true }).click());
    record(
      'Manage roadmap date editing/removal persists; overdue marker keeps current progression status',
    );
    await page.getByRole('link', { name: 'Back to roadmap', exact: true }).click();
    for (const mode of ['fantasy-game', 'anime-adventure', 'normal']) {
      await appearance(mode);
      await page.reload();
      await appearance(mode);
      assert.equal(await page.getByLabel('Roadmap view', { exact: true }).inputValue(), mode);
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await capture(mode + '-' + theme);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      if (mode === 'fantasy-game') await capture('fantasy-mobile');
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    record(
      'all three appearances persist after reload and work in both themes/mobile with equivalent Defense target information',
    );
    await appearance('fantasy-game');
    await page.locator('.defense-date').focus();
    await page.getByRole('tooltip').waitFor();
    assert.match(await page.getByRole('tooltip').innerText(), /days remaining/);
    await page.keyboard.press('Escape');
    const after = await get('roadmap/structure');
    assert.deepEqual(
      after.levels.map((l) => [l.id, l.status, l.completedAt]),
      initial.levels.map((l) => [l.id, l.status, l.completedAt]),
    );
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
  } catch (e) {
    result.status = 'FAIL';
    result.error = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
};
module.exports.fixture = () => {
  const f = require('./roadmap-adventure.browser.cjs').fixture();
  f.levels[1].targetDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (process.argv.includes('--visual-corrections'))
    f.defenseTargetDate = new Date(Date.now() + 50 * 86400000).toISOString().slice(0, 10);
  return f;
};
