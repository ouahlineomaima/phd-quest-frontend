// Real saves are limited to newly-created records in the ownership-verified UX demo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve('.artifacts/feature-3.13/review-06');
async function main() {
  const cfg = configuration(),
    mongo = await new MongoClient(URI).connect();
  await ownedDatabase(mongo, cfg);
  await mongo.close();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {}),
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  const checks = [],
    errors = [],
    createdSkills = [],
    createdCategories = [];
  const push = checks.push.bind(checks);
  checks.push = (text) => {
    console.log('PASS: ' + text);
    return push(text);
  };
  const name = 'UX06 ' + randomUUID().slice(0, 8);
  fs.mkdirSync(output, { recursive: true });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  let roadmapHeaders = {};
  const get = async (p) => {
    const r = await context.request.get(origin + '/api/' + p);
    assert.equal(r.ok(), true, 'Synthetic read ' + p);
    if (p === 'roadmap/structure') {
      const h = r.headers();
      roadmapHeaders = Object.fromEntries(
        ['x-phdq-workspace', 'x-phdq-session'].map((key) => [key, h[key]]),
      );
    }
    return r.json();
  };
  const write = async (method, p, data, version) => {
    const csrf = await get('auth/csrf');
    const r = await context.request.fetch(origin + '/api/' + p, {
      method,
      data,
      headers: {
        Origin: origin,
        'X-PhDQ-Auth': '1',
        'X-CSRF-Token': csrf.csrfToken,
        ...(version ? { 'If-Match': JSON.stringify(version) } : {}),
      },
    });
    assert.equal(r.ok(), true, 'Test-owned mutation ' + p);
    return r.json();
  };
  const tree = () => get('research-skills');
  const drawer = page.locator('#skill-details');
  const modal = page.locator('pq-skill-editors dialog[open]');
  const dismiss = async () => {
    for (let i = 0; i < 6; i++) {
      const button = page
        .locator('.toast-stack:popover-open button[aria-label="Dismiss notification"]')
        .first();
      if (!(await button.isVisible())) break;
      try {
        await button.click({ timeout: 1500 });
      } catch (error) {
        if (await button.isVisible()) throw error;
      }
    }
  };
  const theme = async (dark) => {
    const toggle = page.getByRole('switch', { name: 'Dark theme', exact: true });
    if (((await toggle.getAttribute('aria-checked')) === 'true') !== dark) await toggle.click();
  };
  const close = async () => {
    await drawer.getByRole('button', { name: 'Close skill details', exact: true }).click();
    await drawer.waitFor({ state: 'hidden' });
  };
  const open = async (id) => {
    await page.locator('#skill-node-' + id).click();
    await drawer.waitFor();
  };
  const submit = async (label) => {
    await modal.getByRole('button', { name: label, exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
  };
  const geometry = async (target) => {
    assert.equal(
      await target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= -1 &&
          r.top >= -1 &&
          r.right <= globalThis.innerWidth + 1 &&
          r.bottom <= globalThis.innerHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        );
      }),
      true,
      'Responsive bounds',
    );
  };
  let before;
  try {
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    before = (await get('backup/export')).data;
    await page.goto(origin + '/app/skills');
    await page.locator('.branch').first().waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Refresh skills', exact: true }).count(),
      0,
    );
    await page.getByRole('button', { name: 'List view', exact: true }).click();
    await page.locator('.list-row').first().waitFor();
    assert.equal(await page.locator('.list-row').count(), 10);
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await page.getByText('Page 2 of', { exact: false }).waitFor();
    const selected = await page.locator('.list-row').first().getAttribute('id');
    await page.locator('.list-row').first().click();
    await close();
    assert.equal(await page.locator('.list-row').first().getAttribute('id'), selected);
    await page.getByLabel('Skills per page', { exact: true }).selectOption('20');
    await page.getByText('Page 1 of', { exact: false }).waitFor();
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('.list-row').length === 20,
    );
    assert.equal(await page.locator('.list-row').count(), 20);
    await page.getByLabel('Search skills', { exact: true }).fill('literature');
    await page.waitForFunction(() => globalThis.document.querySelectorAll('.list-row').length < 10);
    assert.equal(
      await page.getByRole('button', { name: 'Next page', exact: true }).isDisabled(),
      true,
    );
    await page.getByLabel('Search skills', { exact: true }).fill('');
    await page.getByRole('button', { name: 'Tree view', exact: true }).click();
    checks.push('tree/list, pagination, filtering and drawer list-state retention');
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await page.setViewportSize({ width, height });
        await theme(dark);
        await page.locator('.skill-workspace').evaluate((el) => (el.scrollTop = 0));
        await geometry(page.locator('.skill-workspace'));
        await page.screenshot({
          path: path.join(output, 'tree-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
      }
    await page.setViewportSize({ width: 1440, height: 900 });
    await theme(true);
    await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
    await modal.getByRole('button', { name: 'Create category', exact: true }).click();
    await modal.getByLabel('Category name', { exact: true }).fill(name + ' branch');
    await modal
      .getByRole('group', { name: 'Category icon', exact: true })
      .getByRole('button', { name: 'sparkles', exact: true })
      .click();
    await modal
      .getByRole('group', { name: 'Category color', exact: true })
      .getByRole('button', { name: 'cyan', exact: true })
      .click();
    await submit('Create category');
    let state = await tree();
    let category = state.categories.find((c) => c.name === name + ' branch');
    assert.ok(category);
    createdCategories.push(category.id);
    assert.equal(category.icon, 'sparkles');
    assert.equal(category.color, 'cyan');
    const other = await write('POST', 'research-skills/categories', {
      name: name + ' other',
      sortOrder: category.sortOrder + 1,
    });
    createdCategories.push(other.id);
    await page.reload();
    await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
    await modal
      .locator('.category-row')
      .filter({ hasText: name + ' other' })
      .getByRole('button', { name: 'Edit category', exact: true })
      .click();
    await modal.getByRole('button', { name: 'Move up', exact: true }).click();
    await submit('Save changes');
    state = await tree();
    assert.ok(
      state.categories.find((c) => c.id === other.id).sortOrder <
        state.categories.find((c) => c.id === category.id).sortOrder,
    );
    checks.push('visual category choices and explicit-save category ordering persist');
    await page.getByRole('button', { name: 'Add skill', exact: true }).click();
    await modal.getByLabel('Skill name', { exact: true }).fill(name + ' practice');
    await modal.getByLabel('Skill category', { exact: true }).selectOption(category.id);
    await submit('Create skill');
    state = await tree();
    let skill = state.skills.find((s) => s.name === name + ' practice');
    createdSkills.push(skill.id);
    const second = await write('POST', 'research-skills', {
      name: name + ' foundation',
      categoryId: category.id,
      sortOrder: skill.sortOrder + 1,
    });
    createdSkills.push(second.id);
    await page.reload();
    await page.getByLabel('Search skills', { exact: true }).fill(name);
    await open(skill.id);
    await drawer.getByRole('button', { name: 'Edit skill', exact: true }).click();
    await modal.getByRole('button', { name: 'Move down', exact: true }).click();
    await dismiss();
    await page.screenshot({ path: path.join(output, 'skill-editor-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await geometry(modal);
    await page.screenshot({ path: path.join(output, 'skill-editor-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    if ((await modal.locator('details').getAttribute('open')) === null)
      await modal.locator('details > summary').click();
    await modal.getByLabel('Search prerequisites', { exact: true }).fill(name + ' foundation');
    await modal.getByRole('checkbox').filter({ visible: true }).first().check();
    await submit('Save changes');
    skill = await get('research-skills/' + skill.id);
    assert.ok(skill.prerequisiteIds.includes(second.id));
    assert.ok(skill.sortOrder > (await get('research-skills/' + second.id)).sortOrder);
    checks.push('skill ordering and searchable prerequisite selection persist');
    await close();
    await open(second.id);
    await drawer.getByRole('button', { name: 'Edit skill', exact: true }).click();
    if ((await modal.locator('details').getAttribute('open')) === null)
      await modal.locator('details > summary').click();
    await modal.getByLabel('Search prerequisites', { exact: true }).fill(name + ' practice');
    await modal.getByRole('checkbox').filter({ visible: true }).first().check();
    await modal.getByRole('button', { name: 'Save changes', exact: true }).click();
    await modal.locator('.pq-modal-body .warning[role=alert]').first().waitFor();
    assert.equal(
      await modal.getByRole('checkbox').filter({ visible: true }).first().isChecked(),
      true,
    );
    await modal.getByRole('button', { name: 'Close editor', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await close();
    await dismiss();
    await open(skill.id);
    checks.push('cyclic prerequisite changes are rejected with the draft retained');

    await drawer.getByRole('tab', { name: 'Activities', exact: true }).click();
    let management = drawer.locator('pq-skill-activities details.activity-management');
    await management.locator(':scope > summary').click();
    let editor = drawer.locator('pq-skill-activities');
    await editor.locator('pq-task-links-picker input[type=checkbox]').first().check();
    await editor.getByLabel('Activity type', { exact: true }).selectOption('research_goal');
    await editor.locator('pq-goal-picker input[type=checkbox]').first().check();
    await editor.getByLabel('Activity type', { exact: true }).selectOption('roadmap_checkpoint');
    await editor.locator('pq-checkpoint-picker input[type=checkbox]').first().check();
    await editor.locator('.selected-activity').nth(2).waitFor();
    assert.equal(await editor.locator('.selected-activity').count(), 3);
    await editor
      .locator('.selected-activity')
      .first()
      .getByLabel('Target proficiency', { exact: true })
      .selectOption('2');
    await editor.getByLabel('Activity type', { exact: true }).selectOption('weekly_task');
    assert.equal(
      await editor.locator('pq-task-links-picker input[type=checkbox]').first().isChecked(),
      true,
    );
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await drawer.getByRole('button', { name: 'Close skill details', exact: true }).click();
    assert.equal(await drawer.isVisible(), true);
    page.on('dialog', (dialog) => dialog.accept());
    const failure = (route) =>
      route.fulfill({ status: 500, json: { message: 'Synthetic save failure' } });
    await context.route('**/api/research-skills/' + skill.id, failure);
    await editor.getByRole('button', { name: 'Save links', exact: true }).click();
    await editor.getByRole('alert').waitFor();
    assert.equal(await editor.locator('.selected-activity').count(), 3);
    assert.equal(await editor.getByText('Unsaved changes', { exact: true }).isVisible(), true);
    await context.unroute('**/api/research-skills/' + skill.id, failure);
    await editor.getByRole('button', { name: 'Save links', exact: true }).click();
    await editor.getByRole('button', { name: 'Save links', exact: true }).waitFor();
    await editor
      .locator('.association-toolbar')
      .getByText('3 linked activities', { exact: true })
      .waitFor();
    skill = await get('research-skills/' + skill.id);
    assert.equal(skill.associations.length, 3);
    assert.equal(skill.associations[0].targetLevel, 2);
    assert.equal(skill.proficiency, 0);
    assert.ok(skill.targeted.some((p) => p.targetLevel === 2));
    await editor.locator('pq-task-links-picker input[type=checkbox]').first().uncheck();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await editor.locator('pq-task-links-picker input[type=checkbox]:checked').first().waitFor();
    assert.equal(
      await editor.locator('pq-task-links-picker input[type=checkbox]').first().isChecked(),
      true,
    );
    checks.push(
      'cross-source links, targets, failure/dismissal drafts, cancel and authoritative readiness persist without proficiency changes',
    );
    await dismiss();
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await page.setViewportSize({ width, height });
        await theme(dark);
        await geometry(drawer);
        await page.screenshot({
          path: path.join(output, 'activities-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
      }
    await page.setViewportSize({ width: 1440, height: 900 });
    await drawer.getByRole('tab', { name: 'Evidence', exact: true }).click();
    await drawer.getByRole('button', { name: 'Add evidence', exact: true }).click();
    await modal.getByLabel('Evidence title', { exact: true }).fill('Synthetic review evidence');
    await modal
      .getByLabel('Evidence description', { exact: true })
      .fill('Test-only supporting explanation');
    await submit('Save evidence');
    skill = await get('research-skills/' + skill.id);
    assert.equal(skill.evidence.length, 1);
    await drawer.getByRole('button', { name: 'Edit evidence', exact: true }).click();
    await modal.getByLabel('Evidence title', { exact: true }).fill('Edited synthetic evidence');
    await submit('Save evidence');
    assert.equal(
      (await get('research-skills/' + skill.id)).evidence[0].title,
      'Edited synthetic evidence',
    );
    for (const level of ['3', '1']) {
      await drawer.getByRole('button', { name: 'Confirm proficiency', exact: true }).click();
      await modal.getByLabel('Confirmed proficiency level', { exact: true }).selectOption(level);
      await modal
        .getByLabel('Justification (optional)', { exact: true })
        .fill('Synthetic assessment ' + level);
      await modal.getByRole('checkbox').check();
      await submit('Confirm proficiency');
    }
    await drawer.getByRole('tab', { name: 'History', exact: true }).click();
    skill = await get('research-skills/' + skill.id);
    assert.equal(skill.proficiency, 1);
    assert.equal(skill.proficiencyHistory.length, 2);
    assert.ok((await drawer.locator('.history li').first().innerText()).includes('Decreased'));
    assert.ok(!(await drawer.locator('.history').innerText()).includes('T00:'));
    await dismiss();
    for (const [width, height, dark] of [
      [1440, 900, true],
      [390, 844, false],
    ]) {
      await page.setViewportSize({ width, height });
      await theme(dark);
      await page.screenshot({
        path: path.join(output, 'history-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
      });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await drawer.getByRole('tab', { name: 'Evidence', exact: true }).click();
    await drawer.getByRole('button', { name: 'Remove evidence', exact: true }).click();
    const [removed] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === 'DELETE' &&
          response.url().includes('/research-skills/' + skill.id + '/evidence/'),
      ),
      submit('Confirm'),
    ]);
    await removed.finished();
    assert.equal(removed.ok(), true);
    assert.equal((await get('research-skills/' + skill.id)).evidence.length, 0);
    checks.push(
      'evidence create/edit/remove and newest-first neutral increase/decrease history persist',
    );
    await close();
    await page.goto(origin + '/app/roadmap');
    await page.locator('.camp-chapter').waitFor();
    const structure = await get('roadmap/structure'),
      level = structure.levels.find((l) => l.status === 'current');
    await context.route('**/api/roadmap/commands', async (route) => {
      const command = route.request().postDataJSON().command;
      assert.equal(command.type, 'link-goals');
      const fixture = structuredClone(structure);
      fixture.levels
        .find((l) => l.id === level.id)
        .checkpoints.find((c) => c.checkpointIdentity === command.checkpointIdentity).goalIds =
        command.goalIds;
      await route.fulfill({ json: fixture, headers: roadmapHeaders });
    });
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await dismiss();
      await page
        .getByRole('button', {
          name: 'Open level ' + level.displayNumber + ': ' + level.title,
          exact: true,
        })
        .click();
      const rd = page.locator('dialog.chapter-drawer[open]');
      await rd.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
      const card = rd.locator('.checkpoint-card').first();
      await card.locator(':scope > summary').click();
      const manage = card.locator('.manage-goals');
      await manage.locator('summary').click();
      const check = manage.locator('input[type=checkbox]').first();
      await check.setChecked(!(await check.isChecked()));
      await manage.getByRole('button', { name: 'Save links', exact: true }).click();
      await page.locator('.toast-stack:popover-open').waitFor();
      assert.equal(
        await page
          .locator('.toast-stack')
          .evaluate((el) => globalThis.getComputedStyle(el).position === 'fixed'),
        true,
      );
      assert.equal(await rd.locator('.toast-stack.in-modal').count(), 0);
      if (width > 760) assert.equal(await rd.locator('.toast-stack').count(), 0);
      await page.screenshot({ path: path.join(output, 'global-roadmap-toast-' + width + '.png') });
      await rd.getByRole('button', { name: 'Close level drawer', exact: true }).click();
    }
    await context.unroute('**/api/roadmap/commands');
    checks.push(
      'one global floating toast remains outside drawer content flow on desktop and modal mobile',
    );
    assert.deepEqual(errors, []);
    checks.push('dark/light desktop, laptop and mobile layouts; no browser runtime errors');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    console.error('Primary browser check failure: ' + String(error.stack));
    throw error;
  } finally {
    try {
      // Existing history is never reset. Archive only the new, named test records.
      for (const id of createdSkills) {
        const record = await get('research-skills/' + id);
        if (!record.archivedAt)
          await write('PATCH', 'research-skills/' + id + '/archive', {}, record.editVersion);
      }
      for (const id of createdCategories) {
        const record = (await tree()).categories.find((c) => c.id === id);
        if (!record.archivedAt)
          await write(
            'PATCH',
            'research-skills/categories/' + id + '/archive',
            {},
            record.editVersion,
          );
      }
      if (before) {
        const after = (await get('backup/export')).data;
        for (const [section, rows] of Object.entries(before)) {
          const ids = new Set(rows.map((r) => r.id));
          assert.deepEqual(
            after[section].filter((row) => ids.has(row.id)),
            rows,
            'Original synthetic ' + section + ' preserved',
          );
        }
        checks.push('all pre-existing synthetic research, rewards, timers and history unchanged');
      }
      fs.writeFileSync(
        path.join(output, 'verification.json'),
        JSON.stringify(
          {
            checks,
            archivedTestSkills: createdSkills.length,
            archivedTestCategories: createdCategories.length,
          },
          null,
          2,
        ),
      );
      await page.screenshot({ path: path.join(output, 'last-state.png') }).catch(() => {});
      await write('POST', 'auth/logout', {}).catch(() => {});
    } finally {
      await browser.close();
    }
  }
  console.log(JSON.stringify({ pass: checks.length, checks, screenshots: output }));
}
main().catch((error) => {
  console.error(String(error.stack));
  process.exitCode = 1;
});
