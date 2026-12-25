// Called only by the existing owned-database roadmap browser harness.
/* global document, innerWidth */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const { PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));

module.exports = async function checkpointActions({ origin, target, currentId }) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await launchBrowser();
  const checks = [],
    errors = [],
    confirmations = [];
  const record = (name) => {
    checks.push(name);
    console.log('PASS: ' + name);
  };
  const output = path.join(backend, '.artifacts/roadmap-level-management/direct-actions');
  fs.mkdirSync(output, { recursive: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', async (dialog) => {
      confirmations.push(dialog.message());
      await dialog.accept();
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill('level-browser@example.test');
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/app/**');
    const get = async () => {
      const response = await context.request.get(origin + '/api/roadmap/structure');
      assert.equal(response.status(), 200);
      return response.json();
    };
    const before = await get();
    const original = before.levels.find((level) => level.id === target.id);
    const open = async (p = page) => {
      await p.goto(origin + '/app/roadmap');
      await p
        .getByRole('button', {
          name: 'Open level 1: ' + target.title,
          exact: true,
        })
        .click();
      const drawer = p.locator('dialog.chapter-drawer[open]');
      await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      return drawer;
    };
    let drawer = await open();
    const shells = () => drawer.locator('.checkpoint-shell');
    const titles = () => drawer.locator('.checkpoint-summary > strong').allTextContents();
    const persist = async (status = 201, suffix = '/api/roadmap/commands') => {
      const response = page.waitForResponse(
        (r) => r.url().endsWith(suffix) && r.request().method() === 'POST',
      );
      await drawer.getByRole('button', { name: 'Save changes', exact: true }).click();
      assert.equal((await response).status(), status);
      if (status === 201)
        await drawer
          .getByRole('button', { name: 'Cancel editing', exact: true })
          .waitFor({ state: 'hidden' });
    };
    const dismissToasts = async () => {
      for (let n = 0; n < 4; n++) {
        await page
          .getByRole('button', { name: 'Dismiss notification', exact: true })
          .evaluateAll((buttons) => buttons.forEach((button) => button.click()));
        await page.waitForTimeout(30);
      }
    };
    assert.equal(
      await drawer.getByRole('button', { name: 'Edit checkpoints', exact: true }).count(),
      0,
    );
    assert.equal(
      await drawer.getByRole('button', { name: 'Add checkpoint', exact: true }).isVisible(),
      true,
    );
    assert.equal(
      await shells()
        .first()
        .getByRole('button', { name: 'Delete checkpoint', exact: true })
        .isDisabled(),
      true,
    );
    const restriction = shells().first().locator('.checkpoint-delete');
    await restriction.focus();
    await page.getByRole('tooltip').filter({ hasText: 'Invalidate before deleting' }).waitFor();
    await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).focus();
    assert.equal(await shells().first().locator('details').first().getAttribute('open'), null);
    record(
      'normal-tab controls; disabled validated deletion and keyboard tooltip do not toggle details',
    );

    await shells().first().getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
    await drawer.locator('[name="checkpoint-title-0"]').waitFor({ state: 'visible' });
    assert.equal(
      await drawer
        .locator('[name="checkpoint-title-0"]')
        .evaluate((el) => document.activeElement === el),
      true,
    );
    await drawer.locator('[name="checkpoint-title-0"]').fill('Cancelled direct edit');
    await drawer.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    assert.equal(
      (await get()).levels.find((level) => level.id === target.id).checkpoints[0].title,
      original.checkpoints[0].title,
    );
    record('direct edit focuses selected editor; cancel preserves persisted checkpoint');

    for (const title of ['Direct optional A', 'Direct optional B']) {
      await drawer.getByRole('button', { name: 'Add checkpoint', exact: true }).click();
      const card = shells().last();
      await card.getByLabel('Checkpoint title', { exact: true }).fill(title);
      await card.getByRole('switch', { name: 'Required checkpoint', exact: true }).click();
    }
    // A subsequent edit action must not discard additions in the shared draft.
    await shells().first().getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
    assert.equal(await shells().count(), 3);
    await persist();
    let saved = (await get()).levels.find((level) => level.id === target.id);
    assert.equal(saved.checkpoints.length, 3);
    assert.equal(saved.status, original.status);
    assert.equal(saved.completedAt, original.completedAt);
    assert.equal(saved.needsRevalidation, original.needsRevalidation);
    assert.deepEqual(saved.checkpoints[0], original.checkpoints[0]);
    record(
      'direct add/edit share one atomic draft; optional additions preserve historical completion and associations',
    );

    drawer = await open();
    await drawer.getByRole('button', { name: 'Move checkpoint 3 up', exact: true }).press('Enter');
    assert.deepEqual(await titles(), [
      original.checkpoints[0].title,
      'Direct optional B',
      'Direct optional A',
    ]);
    assert.equal(await shells().last().locator('details').first().getAttribute('open'), null);
    await shells()
      .last()
      .getByRole('button', { name: 'Drag checkpoint 3 to reorder', exact: true })
      .dragTo(shells().first());
    assert.deepEqual(await titles(), [
      'Direct optional A',
      original.checkpoints[0].title,
      'Direct optional B',
    ]);
    await persist();
    drawer = await open();
    assert.deepEqual(await titles(), [
      'Direct optional A',
      original.checkpoints[0].title,
      'Direct optional B',
    ]);
    saved = (await get()).levels.find((level) => level.id === target.id);
    assert.deepEqual(
      saved.checkpoints.find((cp) => cp.id === original.checkpoints[0].id),
      original.checkpoints[0],
    );
    record(
      'keyboard and real drag-handle reorder preserve disclosure state, identities, links and reload persistence',
    );

    await shells().last().getByRole('button', { name: 'Delete checkpoint', exact: true }).click();
    assert.equal(confirmations.filter((value) => value.startsWith('Delete ')).length, 0);
    await drawer.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    assert.equal(
      (await get()).levels.find((level) => level.id === target.id).checkpoints.length,
      3,
    );
    await shells().last().getByRole('button', { name: 'Delete checkpoint', exact: true }).click();
    await persist(201, '/api/roadmap/commands/confirm');
    assert.equal(confirmations.filter((value) => value.startsWith('Delete ')).length, 1);
    assert.equal(
      (await get()).levels.find((level) => level.id === target.id).checkpoints.length,
      2,
    );
    record(
      'direct deletion is staged; cancel restores it; save uses exactly one guarded deletion confirmation',
    );

    await shells().first().getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
    await drawer.locator('[name="checkpoint-title-0"]').fill('Retained stale direct draft');
    const other = await context.newPage();
    const otherDrawer = await open(other);
    await otherDrawer
      .locator('.checkpoint-shell')
      .first()
      .getByRole('button', { name: 'Edit checkpoint', exact: true })
      .click();
    await otherDrawer.locator('[name="checkpoint-title-0"]').fill('Latest direct checkpoint');
    const concurrent = other.waitForResponse(
      (r) => r.url().endsWith('/api/roadmap/commands') && r.request().method() === 'POST',
    );
    await otherDrawer.getByRole('button', { name: 'Save changes', exact: true }).click();
    assert.equal((await concurrent).status(), 201);
    await other.close();
    await persist(409);
    assert.equal(
      await drawer.locator('[name="checkpoint-title-0"]').inputValue(),
      'Retained stale direct draft',
    );
    await drawer.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    drawer = await open();
    assert.equal((await titles())[0], 'Latest direct checkpoint');
    record(
      'concurrent tab save rejects stale draft with 409 and retains fields until cancellation',
    );

    await dismissToasts();
    for (const [theme, width, height] of [
      ['dark', 1366, 768],
      ['light', 390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        (value) => document.documentElement.setAttribute('data-theme', value),
        theme,
      );
      await shells().first().getByRole('button', { name: 'Edit checkpoint', exact: true }).click();
      await drawer
        .getByRole('button', { name: 'Save changes', exact: true })
        .waitFor({ state: 'visible' });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
      );
      assert.equal(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
      const save = await drawer
        .getByRole('button', { name: 'Save changes', exact: true })
        .boundingBox();
      assert.ok(save.y >= 0 && save.y + save.height <= height);
      await page.screenshot({ path: path.join(output, theme + '.png') });
      await drawer.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    }
    const after = await get();
    assert.deepEqual(
      after.levels.filter((level) => level.id !== target.id),
      before.levels.filter((level) => level.id !== target.id),
    );
    assert.equal(after.levels.find((level) => level.status === 'current').id, currentId);
    assert.deepEqual(errors, []);
    record(
      'dark desktop / light mobile, fixed footer, no horizontal overflow, unchanged subsequent levels and current position',
    );
    fs.writeFileSync(
      path.join(output, 'results.json'),
      JSON.stringify({ checks, errors }, null, 2),
    );
    console.log(JSON.stringify({ checkpointActionChecks: checks, screenshots: output }, null, 2));
  } finally {
    await browser.close();
  }
};
