/* global document, innerWidth */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend'),
  out = path.join(backend, '.artifacts/feature-10-4');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs')),
  { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
async function main() {
  const fixture = JSON.parse(fs.readFileSync(path.join(out, 'fixtures.private.json'))),
    pointer = JSON.parse(
      fs.readFileSync(
        path.join(backend, '.artifacts/feature-6-notifications/current-acceptance.private.json'),
      ),
    );
  assert.equal(fixture.status, 'READY');
  assert.equal(pointer.origin, 'http://127.0.0.1:4312');
  const origin = pointer.origin;
  const result = { checks: [], errors: [], requests: 0 },
    browser = await launchBrowser(),
    context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => result.errors.push(e.message));
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500)
      result.errors.push('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname);
  });
  await context.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (['http:', 'https:'].includes(u.protocol) && u.origin !== origin) return r.abort();
    if (++result.requests > 350) {
      result.errors.push('Request ceiling');
      return r.abort();
    }
    return r.continue();
  });
  const shot = async (name) =>
    page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
  try {
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(fixture.primary);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    if (process.argv.includes('--creation-only')) {
      await page.goto(origin + '/app/competitions');
      await page.getByRole('tab', { name: 'Upcoming', exact: true }).click();
      const existing = page
        .locator('article.social-item')
        .filter({ hasText: 'F10.4 Browser creation 0 invitations' });
      await existing.waitFor();
      assert.match(await existing.innerText(), /1 participant.*0 invited/s);
      await page.getByRole('button', { name: 'Create competition', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'Create competition', exact: true });
      const title = 'F10.4 Browser creation 2 invitations';
      await form.getByLabel('Competition name', { exact: true }).fill(title);
      for (const name of ['Jordan Reed', 'Blair Rivers'])
        await form.getByRole('checkbox', { name, exact: true }).check();
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
      );
      await form.getByRole('button', { name: 'Create competition', exact: true }).click();
      const r = await response;
      assert.equal(r.status(), 201);
      const c = await r.json();
      await form.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('pq-competition-drawer').count(), 0);
      const card = page.locator('article.social-item').filter({ hasText: title });
      await card.waitFor();
      assert.match(await card.innerText(), /1 participant.*2 invited/s);
      fs.appendFileSync(
        path.join(out, 'ACCEPTANCE.private.md'),
        '\nTwo-invitation browser example: ' +
          origin +
          '/app/competitions?competition=' +
          c.id +
          '\n',
      );
      result.checks.push(
        'Zero/two invitations exclude creator; creation closes without opening drawer and refreshes Upcoming list',
      );
      assert.deepEqual(result.errors, []);
      result.status = 'PASS';
      return;
    }
    await page.goto(origin + '/app/challenges?tab=rewards');
    await page.getByText('F10.4 Shared Reading Rally', { exact: true }).waitFor();
    assert.equal(await page.locator('[data-kind="penalty"]').count(), 4);
    assert.equal(
      await page.locator('[data-kind="xp-deduction"],[data-kind="freeze-forfeiture"]').count(),
      0,
    );
    const pending = page
      .locator('[data-kind="penalty"]')
      .filter({ hasText: 'F10.4 Final Stretch' });
    assert.match(await pending.innerText(), /40 XP deducted/);
    assert.match(await pending.innerText(), /60 XP pending/);
    await pending.getByRole('button', { name: 'View payments', exact: true }).click();
    await page
      .getByRole('region', { name: 'Penalty payments' })
      .getByText('40 XP deducted', { exact: true })
      .waitFor();
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await shot('rewards-grouped-' + theme);
    }
    result.checks.push(
      'Real competition names, single grouped penalties, correct paid/pending totals, expandable authenticated payments',
    );
    const invitation = fixture.competitions.find((c) => c.title === 'F10.4 High Stakes Invitation');
    await page.goto(origin + '/app/competitions?competition=' + invitation.id);
    let drawer = page.getByRole('dialog', { name: invitation.title, exact: true });
    await drawer.getByText('1 participant', { exact: false }).waitFor();
    assert.match(await drawer.innerText(), /4 invited/);
    assert.match(await drawer.innerText(), /100 XP/);
    assert.equal(await drawer.locator('.ranking-rewards pq-icon[name="medal"]').count(), 3);
    assert.doesNotMatch(await drawer.locator('.ranking-rewards').innerText(), /\?/);
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Create competition', exact: true }).click();
    let form = page.getByRole('dialog', { name: 'Create competition', exact: true });
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const boxes = await Promise.all(
        [1, 2, 3].map((n) =>
          form.getByLabel('Place ' + n + ' Streak Freezes', { exact: true }).boundingBox(),
        ),
      );
      assert.ok(
        boxes.every(
          (b) => Math.abs(b.y - boxes[0].y) < 2 && Math.abs(b.width - boxes[0].width) < 2,
        ),
      );
      assert.ok(
        (await form.getByLabel('Competition mode', { exact: true }).boundingBox()).y <
          (await form.getByLabel('Competition name', { exact: true }).boundingBox()).y,
      );
      await shot('competition-form-' + theme);
    }
    await form.getByLabel('Competition mode', { exact: true }).selectOption('high-stakes');
    assert.equal(
      await form
        .getByRole('checkbox', { name: 'Last place forfeits one Streak Freeze', exact: true })
        .count(),
      0,
    );
    assert.match(await form.innerText(), /100 XP/);
    await page.setViewportSize({ width: 390, height: 844 });
    const one = await form.getByLabel('Place 1 Streak Freezes', { exact: true }).boundingBox(),
      two = await form.getByLabel('Place 2 Streak Freezes', { exact: true }).boundingBox();
    assert.ok(two.y > one.y);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await form
      .getByRole('checkbox', { name: 'I accept the High Stakes rules and consequences.' })
      .scrollIntoViewIfNeeded();
    await shot('high-stakes-mobile');
    result.checks.push(
      'Mode first, equal desktop ranking row, mobile stacking, both themes, mandatory High Stakes warning and labeled medals/snowflakes',
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    await form.getByLabel('Competition mode', { exact: true }).selectOption('classic');
    for (const invitees of [[], ['Jordan Reed', 'Blair Rivers']]) {
      if (invitees.length) {
        await page.getByRole('button', { name: 'Create competition', exact: true }).click();
        form = page.getByRole('dialog', { name: 'Create competition', exact: true });
      }
      const title = 'F10.4 Browser creation ' + invitees.length + ' invitations';
      await form.getByLabel('Competition name', { exact: true }).fill(title);
      for (const name of invitees) await form.getByRole('checkbox', { name, exact: true }).check();
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/api/competitions') && r.request().method() === 'POST',
      );
      await form.getByRole('button', { name: 'Create competition', exact: true }).click();
      const r = await response;
      assert.equal(r.status(), 201);
      const c = await r.json();
      await form.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('pq-competition-drawer').count(), 0);
      await page.getByRole('tab', { name: 'Upcoming', exact: true }).click();
      const card = page.locator('article.social-item').filter({ hasText: title });
      await card.waitFor();
      assert.match(
        await card.innerText(),
        new RegExp('1 participant.*' + invitees.length + ' invited', 's'),
      );
      fs.appendFileSync(
        path.join(out, 'ACCEPTANCE.private.md'),
        '\nBrowser-created ' +
          invitees.length +
          '-invitation example: ' +
          origin +
          '/app/competitions?competition=' +
          c.id +
          '\n',
      );
    }
    result.checks.push(
      'Zero/two invitations exclude creator; real creation closes without opening drawer and refreshes Upcoming list',
    );
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
  } catch (e) {
    result.status = 'FAIL';
    result.error = e.message;
    await shot('failure').catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
