// Real API browser verification against an owned disposable auth-test database.
/* global document, window */
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { harness, verified, PASSWORD } = require(path.join(backend, 'test/auth/helpers.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const ok = (response) => {
  assert.ok([200, 201].includes(response.status), JSON.stringify(response.body));
  return response.body;
};
async function main() {
  const h = await harness({
    AUTH_PUBLIC_ORIGIN: 'http://localhost:4200',
    AUTH_RATE_SESSION_IP: '1000',
    AUTH_RATE_SESSION_ACCOUNT: '1000',
  });
  let browser;
  try {
    const a = h.client(),
      b = h.client();
    await verified(h, a, 'resources-ui-a@example.test');
    await verified(h, b, 'resources-ui-b@example.test');
    ok(await a.request('/research/initialization/empty', {}));
    ok(await b.request('/research/initialization/empty', {}));
    const draft = ok(
      await a.request('/weekly-plans/planning/preview', {
        requestId: randomUUID(),
        kind: 'create-plan',
        date: '2026-12-07',
        plan: {
          title: 'Resource review week',
          tasks: [
            {
              id: 'read',
              date: '2026-12-07',
              title: 'Synthetic reading task',
              estimatedMinutes: 25,
              xpReward: 5,
              priority: 'medium',
              isOptional: false,
              deliverable: 'Reading notes',
            },
          ],
          goals: [{ title: 'Synthetic resource goal', scope: 'research' }],
        },
      }),
    );
    const planned = ok(
      await a.request('/weekly-plans/planning/confirm', {
        command: draft.command,
        revision: draft.revision,
        digest: draft.digest,
      }),
    );
    const plan = planned.plans[0],
      goal = planned.goals[0];
    const baseline = ok(await a.request('/gamification/summary'));
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: { width: 1366, height: 650 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [],
      requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && message.text().startsWith('ERROR '))
        errors.push(message.text());
    });
    page.on('dialog', (dialog) => dialog.accept());
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, query: url.search, method: route.request().method() });
      assert.equal(url.origin, 'http://localhost:4200');
      const response = await route.fetch({
        url: h.base + url.pathname + url.search,
        timeout: 20000,
      });
      await route.fulfill({ response });
    });
    const login = async (email) => {
      await page.goto('http://localhost:4200/login');
      await page.getByLabel('Email address', { exact: true }).fill(email);
      await page.locator('#password').fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL(/\/app/);
    };
    await login('resources-ui-a@example.test');
    const chooseOption = async (scope, label, option) => {
      await scope.getByRole('button', { name: new RegExp('^' + label + ':') }).click();
      const trigger = await scope
        .getByRole('button', { name: new RegExp('^' + label + ':') })
        .boundingBox();
      const panel = await scope.locator('.select-options:popover-open').boundingBox();
      assert.ok(Math.abs(trigger.width - panel.width) <= 1, 'selector matches trigger width');
      assert.ok(Math.abs(trigger.x - panel.x) <= 1, 'selector aligns with trigger');
      assert.ok(
        panel.y >= 7 && panel.y + panel.height <= page.viewportSize().height - 7,
        'menu stays in viewport',
      );
      await scope.getByRole('menuitemradio', { name: option, exact: true }).click();
    };
    await page.goto('http://localhost:4200/app/resources');
    await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
    const categories = page.locator('pq-resource-categories dialog');
    assert.equal(
      await categories
        .getByRole('button', { name: 'Initialize default categories', exact: true })
        .count(),
      0,
    );
    await categories.getByText('AI conversation', { exact: true }).waitFor();
    await categories.getByRole('button', { name: 'Add category', exact: true }).click();
    await categories.getByLabel('Category name', { exact: true }).fill('Synthetic Methods');
    await categories.getByRole('button', { name: 'Save category', exact: true }).click();
    await categories.getByText('Synthetic Methods', { exact: true }).waitFor();
    await categories
      .getByRole('button', { name: 'Move Synthetic Methods up', exact: true })
      .click();
    await categories.getByRole('button', { name: 'Save order', exact: true }).click();
    await categories.getByRole('button', { name: 'Done', exact: true }).click();
    const allCategories = ok(await a.request('/resource-categories?pageSize=50')).items;
    const aiCategory = allCategories.find((row) => row.defaultKey === 'ai-conversation');
    assert.equal(allCategories.find((row) => row.name === 'Synthetic Methods').sortOrder, 7);
    const addResource = async (title, url) => {
      await page.getByRole('button', { name: 'Add resource', exact: true }).click();
      const editor = page.locator('pq-resource-editor dialog');
      await editor.getByLabel('Resource title', { exact: true }).fill(title);
      await editor.getByLabel('Resource URL', { exact: true }).fill(url);
      await editor.getByRole('button', { name: 'Add resource', exact: true }).click();
      await editor.getByText('Resource category is required.', { exact: true }).waitFor();
      await chooseOption(editor, 'Resource category', 'AI conversation');
      return editor;
    };
    let editor = await addResource('UI Resource Alpha', 'https://chatgpt.com/c/synthetic-resource');
    assert.equal(
      await editor.getByLabel('Resource provider', { exact: true }).inputValue(),
      'ChatGPT',
    );
    await editor.getByLabel('Resource provider', { exact: true }).fill('Manual provider');
    await editor.getByRole('button', { name: 'Add resource', exact: true }).click();
    await page.getByRole('button', { name: 'UI Resource Alpha', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'UI Resource Alpha', exact: true }).waitFor();
    ok(
      await a.request('/resources', {
        categoryId: allCategories.find((row) => row.name === 'Synthetic Methods').id,
        title: 'Protected category reference',
        url: 'https://example.test/used-category',
      }),
    );
    await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
    await categories.getByRole('button', { name: 'Delete Synthetic Methods', exact: true }).click();
    await page.getByText(/Reassign all resources in this category/).waitFor();
    assert.equal(await categories.locator('.field-error').count(), 0);
    await categories.getByText('Synthetic Methods', { exact: true }).waitFor();
    await categories.getByRole('button', { name: 'Done', exact: true }).click();
    editor = await addResource('Do not overwrite', 'https://chatgpt.com/c/synthetic-resource');
    await editor.getByRole('button', { name: 'Add resource', exact: true }).click();
    await editor.getByRole('button', { name: 'Reuse existing', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    const resource = ok(await a.request('/resources?search=synthetic-resource')).items[0];
    assert.equal(resource.title, 'UI Resource Alpha');
    assert.equal(resource.provider, 'Manual provider');
    await page.getByRole('button', { name: 'Actions for UI Resource Alpha', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit resource', exact: true }).click();
    editor = page.locator('pq-resource-editor dialog');
    await editor.locator('summary').click();
    await editor
      .getByLabel('Resource description', { exact: true })
      .fill('Synthetic persisted description');
    await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    assert.equal(
      ok(await a.request('/resources/' + resource.id)).description,
      'Synthetic persisted description',
    );
    await page.getByRole('button', { name: 'Actions for UI Resource Alpha', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Archive resource', exact: true }).click();
    await page
      .locator('pq-resource-lifecycle')
      .getByRole('button', { name: 'Archive resource', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'UI Resource Alpha', exact: true })
      .waitFor({ state: 'detached' });
    await chooseOption(page, 'Resource status', 'Archived');
    await page.getByRole('button', { name: 'Actions for UI Resource Alpha', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Restore resource', exact: true }).click();
    await page
      .locator('pq-resource-lifecycle')
      .getByRole('button', { name: 'Restore resource', exact: true })
      .click();
    await page.locator('pq-resource-lifecycle').waitFor({ state: 'detached' });
    await chooseOption(page, 'Resource status', 'Active');
    for (let i = 0; i < 6; i++)
      ok(
        await a.request('/resources', {
          categoryId: aiCategory.id,
          title: 'Synthetic reference ' + i,
          url: 'https://example.test/reference-' + i,
        }),
      );
    await page.reload();
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await page.getByRole('button', { name: 'UI Resource Alpha', exact: true }).waitFor();
    assert.ok(
      requests.some(
        (request) =>
          request.path === '/api/resources' &&
          request.query.includes('page=2') &&
          request.query.includes('pageSize=5'),
      ),
    );
    console.log('PASS library/category/provider/duplicate/pagination');
    await page.goto('http://localhost:4200/app/weekly-plan?week=' + plan.id);
    const task = page.locator('pq-plan-task').filter({ hasText: 'Synthetic reading task' });
    if (!(await task.count())) {
      await page.getByRole('button', { name: /Monday/ }).click();
    }
    await task.locator('details.task-resources > summary').click();
    try {
      await task.getByRole('button', { name: 'Link resources', exact: true }).click();
    } catch (error) {
      console.error(
        JSON.stringify({
          stage: 'task resource section',
          errors,
          open: await task.locator('details.task-resources').getAttribute('open'),
          sectionCount: await task.locator('pq-activity-resources').count(),
        }),
      );
      throw error;
    }
    const picker = page.locator('pq-resource-picker dialog');
    await picker.locator('#resource-picker-search').fill('UI Resource Alpha');
    await picker.getByRole('checkbox', { name: /UI Resource Alpha/ }).check();
    await picker.getByRole('button', { name: 'Save links', exact: true }).click();
    await picker.waitFor({ state: 'detached' });
    await task.getByText('UI Resource Alpha', { exact: true }).waitFor();
    assert.equal(
      ok(await a.request('/resources/targets/task/' + encodeURIComponent(plan.weekId + ':read')))
        .pagination.total,
      1,
    );
    console.log('PASS task resource linking');
    await page.goto('http://localhost:4200/app/goals');
    await page
      .locator('pq-goal-card')
      .filter({ hasText: 'Synthetic resource goal' })
      .getByRole('button', { name: 'View details', exact: true })
      .click();
    await page.getByRole('tab', { name: 'Resources', exact: true }).click();
    await page
      .locator('pq-goal-details')
      .getByRole('button', { name: 'Link resources', exact: true })
      .click();
    await page.locator('#resource-picker-search').fill('UI Resource Alpha');
    await page.getByRole('checkbox', { name: /UI Resource Alpha/ }).check();
    await page
      .locator('pq-resource-picker')
      .getByRole('button', { name: 'Save links', exact: true })
      .click();
    await page.locator('pq-resource-picker').waitFor({ state: 'detached' });
    await page.locator('pq-goal-details').getByText('UI Resource Alpha', { exact: true }).waitFor();
    assert.equal(ok(await a.request('/resources/targets/goal/' + goal.id)).pagination.total, 1);
    console.log('PASS goal resource linking');
    await page.goto('http://localhost:4200/app/resources');
    await page.getByLabel('Search resources', { exact: true }).fill('UI Resource Alpha');
    await page.getByRole('button', { name: 'UI Resource Alpha', exact: true }).click();
    const drawer = page.locator('pq-resource-drawer dialog.pq-drawer');
    await drawer.getByRole('tab', { name: 'Linked tasks', exact: true }).click();
    await drawer.getByText('Synthetic reading task', { exact: true }).waitFor();
    await drawer
      .getByRole('button', { name: 'Unlink Synthetic reading task', exact: true })
      .click();
    await drawer.getByText('No linked tasks.', { exact: true }).waitFor();
    assert.equal(await drawer.locator('pq-pagination').count(), 0);
    await drawer.getByRole('button', { name: 'Link tasks', exact: true }).click();
    const activityPicker = page.locator('pq-resource-activity-picker dialog');
    await activityPicker.getByLabel('Search activities', { exact: true }).fill('Synthetic reading');
    await activityPicker.getByRole('checkbox', { name: /Synthetic reading task/ }).check();
    await activityPicker.getByRole('button', { name: 'Save links', exact: true }).click();
    await activityPicker.waitFor({ state: 'detached' });
    await drawer.getByText('Synthetic reading task', { exact: true }).dblclick();
    await page.waitForURL(/weekly-plan.*task=read/);
    await page.locator('#weekly-task-read').waitFor();
    assert.equal(
      await page.locator('#weekly-task-read').evaluate((node) => node === document.activeElement),
      true,
    );
    await page.goto('http://localhost:4200/app/resources?resource=' + resource.id);
    await drawer.getByRole('tab', { name: 'Linked goals', exact: true }).click();
    await drawer
      .getByRole('button', { name: 'Unlink Synthetic resource goal', exact: true })
      .click();
    await drawer.getByText('No linked goals.', { exact: true }).waitFor();
    await drawer.getByRole('button', { name: 'Link goals', exact: true }).click();
    await activityPicker.getByRole('checkbox', { name: /Synthetic resource goal/ }).check();
    await activityPicker.getByRole('button', { name: 'Save links', exact: true }).click();
    await activityPicker.waitFor({ state: 'detached' });
    await drawer
      .getByRole('button', { name: 'View details for Synthetic resource goal', exact: true })
      .click();
    await page.waitForURL(/goals\?goal=/);
    await page.getByRole('tab', { name: 'Resources', exact: true }).click();
    await page
      .locator('pq-goal-details')
      .getByRole('button', { name: 'UI Resource Alpha', exact: true })
      .click();
    await page.waitForURL(/resources\?resource=/);
    await drawer.getByRole('tab', { name: 'Linked goals', exact: true }).click();
    await drawer.getByText('Synthetic resource goal', { exact: true }).waitFor();
    await drawer.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('pq-resource-editor dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('pq-resource-editor').waitFor({ state: 'detached' });
    assert.equal(await drawer.isVisible(), true);
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByLabel('Search resources', { exact: true }).fill('UI Resource Alpha');
    await page.getByRole('button', { name: 'UI Resource Alpha', exact: true }).waitFor();
    const screenshotDir = path.resolve('.artifacts/resources');
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({
      path: path.join(screenshotDir, 'resources-desktop-dark.png'),
      fullPage: true,
    });
    await page.locator('pq-theme-switch button').first().click();
    await page.screenshot({
      path: path.join(screenshotDir, 'resources-desktop-light.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)),
        ),
    );
    await page.screenshot({
      path: path.join(screenshotDir, 'resources-mobile.png'),
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      true,
    );
    const external = page.getByRole('link', { name: /Open UI Resource Alpha/ });
    assert.equal(await external.getAttribute('target'), '_blank');
    assert.match(await external.getAttribute('rel'), /noopener/);
    const summary = ok(await a.request('/gamification/summary'));
    assert.equal(summary.totalXp, baseline.totalXp);
    assert.equal(summary.currentStreak, baseline.currentStreak);
    assert.equal(ok(await b.request('/resources?status=all')).pagination.total, 0);
    await page.setViewportSize({ width: 1366, height: 650 });
    await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
    await page.waitForURL(/\/login/);
    await page.goto('http://localhost:4200/login');
    await login('resources-ui-b@example.test');
    await page.goto('http://localhost:4200/app/resources');
    await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
    await page.getByText('Space for useful discoveries', { exact: true }).waitFor();
    assert.equal(await page.getByText('UI Resource Alpha', { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        status: 'PASS',
        checks: [
          'category initialization/create/order',
          'provider override',
          'create/reload/duplicate reuse',
          'backend pagination',
          'task and goal links',
          'typed drawer pages',
          'dark/light/mobile',
          'safe external links',
          'XP/streak preservation',
          'private-state isolation',
        ],
        screenshots: screenshotDir,
        apiRequests: requests.length,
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
