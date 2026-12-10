/* global document */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { harness, verified, PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const ok = (r) => {
  assert.ok([200, 201].includes(r.status), JSON.stringify(r.body));
  return r.body;
};
async function main() {
  const h = await harness({
    AUTH_PUBLIC_ORIGIN: 'http://localhost:4200',
    AUTH_RATE_SESSION_IP: '1000',
    AUTH_RATE_SESSION_ACCOUNT: '1000',
  });
  let browser;
  try {
    const client = h.client();
    await verified(h, client, 'resource-import-ui@example.test');
    ok(await client.request('/research/initialization/empty', {}));
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => dialog.accept());
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      assert.equal(url.origin, 'http://localhost:4200');
      const response = await route.fetch({
        url: h.base + url.pathname + url.search,
        timeout: 20000,
      });
      await route.fulfill({ response });
    });
    await page.goto('http://localhost:4200/login');
    await page.getByLabel('Email address', { exact: true }).fill('resource-import-ui@example.test');
    await page.locator('#password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(/\/app/);
    const chooseOption = async (scope, label, option) => {
      await scope.getByRole('button', { name: new RegExp('^' + label + ':') }).click();
      await scope.getByRole('menuitemradio', { name: option, exact: true }).click();
    };
    const select = async (file) => {
      await page.goto('http://localhost:4200/app/weekly-plan');
      await page.getByRole('button', { name: /Import JSON/ }).click();
      const dialog = page.locator('pq-import-dialog dialog');
      await dialog.locator('input[type=file]').setInputFiles({
        name: 'synthetic-plan.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
      });
      await dialog.getByText(file.title, { exact: true }).first().waitFor();
      return dialog;
    };
    const confirm = async (dialog) => {
      await dialog.getByRole('button', { name: 'Continue to confirm', exact: true }).click();
      await dialog.getByRole('button', { name: 'Confirm import', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
    };
    const legacy = require('../../public/help/examples/weekly-plan.v1.example.json');
    let dialog = await select(legacy);
    assert.equal(await dialog.locator('pq-resource-import-review').count(), 0);
    await confirm(dialog);
    dialog = await select(
      require('../../public/help/examples/weekly-plan.resources.v1.example.json'),
    );
    await confirm(dialog);
    const publicResource = ok(await client.request('/resources?search=Google%20Scholar')).items[0];
    assert.deepEqual(publicResource.linkCounts, { tasks: 1, goals: 1, total: 2 });
    const file = {
      schemaVersion: 1,
      weekId: '2027-01-03',
      startDate: '2027-01-03',
      endDate: '2027-01-09',
      title: 'Synthetic resource import',
      objectives: ['Imported research goal'],
      tasks: [
        {
          id: 'verify-sources',
          date: '2027-01-04',
          title: 'Verify supplied sources',
          estimatedMinutes: 25,
          xpReward: 5,
          priority: 'medium',
          isOptional: false,
          deliverable: 'Source notes',
        },
      ],
      resourceImport: {
        resources: [
          {
            id: 'R1',
            title: 'Imported reference',
            url: 'https://example.test/supplied-source',
            category: 'UI Imported Sources',
          },
        ],
        links: {
          tasks: [{ taskId: 'verify-sources', resourceIds: ['R1'] }],
          goals: [{ goalId: 'objective:0', resourceIds: ['R1'] }],
        },
      },
    };
    dialog = await select(file);
    const review = dialog.locator('pq-resource-import-review');
    assert.equal(
      await dialog.getByRole('button', { name: 'Continue to confirm', exact: true }).isDisabled(),
      true,
    );
    await chooseOption(
      review,
      'Category resolution: UI Imported Sources',
      'Create custom category',
    );
    await dialog.getByRole('button', { name: 'Review resolutions', exact: true }).click();
    await review.getByText(/New resource/).waitFor({ state: 'attached' });
    await confirm(dialog);
    let resource = ok(await client.request('/resources?search=supplied-source')).items[0];
    assert.deepEqual(resource.linkCounts, { tasks: 1, goals: 1, total: 2 });
    assert.equal(ok(await client.request('/weekly-plans')).length, 2);
    dialog = await select(file);
    await dialog
      .locator('pq-resource-import-review')
      .getByText(/Reuse · saved metadata unchanged/)
      .waitFor({ state: 'attached' });
    await confirm(dialog);
    assert.equal(ok(await client.request('/resources')).pagination.total, 3);
    resource = ok(await client.request('/resources/' + resource.id));
    ok(
      await client.request(
        '/resources/' + resource.id + '/archive',
        {},
        { headers: { 'If-Match': JSON.stringify(resource.editVersion) } },
      ),
    );
    dialog = await select(file);
    await chooseOption(dialog, 'Archived resource: Imported reference', 'Restore and reuse');
    await dialog.getByRole('button', { name: 'Review resolutions', exact: true }).click();
    await confirm(dialog);
    assert.equal(ok(await client.request('/resources/' + resource.id)).archivedAt, null);
    const alias = structuredClone(file);
    alias.resourceImport.links.goals[0].goalId = 'G1';
    dialog = await select(alias);
    await dialog
      .locator('pq-resource-import-review')
      .getByRole('radio', { name: /Imported research goal/ })
      .check();
    await dialog.getByRole('button', { name: 'Review resolutions', exact: true }).click();
    await confirm(dialog);
    assert.deepEqual(ok(await client.request('/resources/' + resource.id)).linkCounts, {
      tasks: 1,
      goals: 1,
      total: 2,
    });
    const mismatch = structuredClone(file);
    mismatch.resourceImport.resources[0].category = 'Documentation';
    mismatch.resourceImport.resources[0].title = 'Imported alternative title';
    dialog = await select(mismatch);
    await dialog.getByText('Existing category', { exact: true }).waitFor();
    await dialog.getByText('Imported category', { exact: true }).waitFor();
    assert.equal(
      await dialog.getByRole('heading', { name: 'Validated sections', exact: true }).count(),
      0,
    );
    const shots = path.resolve('.artifacts/resources');
    fs.mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, 'import-conflict-dark.png'), fullPage: true });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
    await page.screenshot({ path: path.join(shots, 'import-conflict-light.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(shots, 'import-conflict-mobile.png'), fullPage: true });
    assert.equal(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
    });
    await chooseOption(
      dialog,
      'Category resolution: Documentation',
      'Preserve saved category and metadata',
    );
    assert.equal(
      await dialog.getByRole('button', { name: 'Continue to confirm', exact: true }).isDisabled(),
      true,
    );
    await dialog.getByRole('button', { name: 'Review resolutions', exact: true }).click();
    await confirm(dialog);
    assert.equal(ok(await client.request('/resources/' + resource.id)).title, 'Imported reference');
    assert.equal(
      ok(await client.request('/resources/' + resource.id)).categoryId,
      resource.categoryId,
    );
    const invalid = structuredClone(file);
    invalid.resourceImport.links.tasks[0].taskId = 'missing';
    dialog = await select(invalid);
    assert.equal(
      await dialog.getByRole('button', { name: 'Continue to confirm', exact: true }).isDisabled(),
      true,
    );
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    const missing = structuredClone(file);
    delete missing.tasks[0].priority;
    await page.getByRole('button', { name: /Import JSON/ }).click();
    dialog = page.locator('pq-import-dialog dialog');
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'missing-field.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(missing)),
    });
    await dialog.getByText(/Missing required field\. Add priority/).waitFor();
    assert.equal(await page.getByText(/This link is invalid, expired|If using a link/).count(), 0);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    const weeks = ok(await client.request('/weekly-plans'));
    const week = weeks.find((row) => row.weekId === file.weekId);
    assert.equal(ok(await client.request('/weekly-plans/' + week.id)).tasks.length, 1);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        status: 'PASS',
        checks: [
          'legacy import',
          'explicit custom category',
          'transactional resource import',
          'reimport idempotency',
          'archived restore resolution',
          'existing goal alias mapping',
          'dangling task blocks confirmation',
        ],
      }),
    );
  } finally {
    if (browser) await browser.close();
    await h.close();
  }
}
main().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
