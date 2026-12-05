// Existing synthetic demo only. Roadmap writes are browser fixtures, never database writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration } = require(path.join(backend, 'scripts/ux-demo/config.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200';
const output = path.resolve('.artifacts/feature-3.13/review-05a/refinements');
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function main() {
  const cfg = configuration();
  const chrome = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe'))
    .find(fs.existsSync);
  const browser = await launchBrowser(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const cases = [],
    writes = [],
    unexpected = [],
    errors = [];
  let structure = null,
    levels = [],
    goals = [],
    headers = {},
    failYear = false;
  const check = async (name, run) => {
    if (process.env.PHDQ_ROADMAP_CASE && !new RegExp(process.env.PHDQ_ROADMAP_CASE, 'i').test(name))
      return;
    try {
      await run();
      cases.push(name);
      console.log('PASS: ' + name);
    } catch (error) {
      throw new Error(name + ': ' + String(error.message).split('\n')[0], { cause: error });
    }
  };
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true, 'Synthetic API read');
    if (endpoint === 'roadmap') {
      const h = response.headers();
      headers = Object.fromEntries(
        ['x-phdq-workspace', 'x-phdq-session'].map((key) => [key, h[key]]),
      );
    }
    return response.json();
  };
  const drawer = page.locator('dialog.chapter-drawer[open]');
  const button = (name) => drawer.getByRole('button', { name, exact: true });
  const open = async (level) => {
    await page
      .getByRole('button', {
        name: 'Open level ' + (level.displayNumber ?? level.levelNumber) + ': ' + level.title,
        exact: true,
      })
      .click();
    await drawer.getByRole('heading', { name: level.title, exact: true }).waitFor();
  };
  const close = async () => {
    await button('Close level drawer').click();
    await drawer.waitFor({ state: 'hidden' });
  };
  const checkpoint = (cp) =>
    drawer.locator('details.checkpoint-card[data-checkpoint-id="' + cp.id + '"]');
  const geometry = async () => {
    const result = await drawer.evaluate((el) => {
      const panel = el.getBoundingClientRect(),
        body = el.querySelector('.pq-modal-body'),
        footer = el.querySelector('.pq-modal-footer').getBoundingClientRect(),
        close = el.querySelector('.pq-modal-header .icon-button'),
        r = close.getBoundingClientRect();
      return {
        fits:
          panel.left >= 0 &&
          panel.right <= globalThis.innerWidth + 1 &&
          panel.bottom <= globalThis.innerHeight + 1 &&
          panel.top >= 0,
        body: body.scrollWidth <= body.clientWidth + 1,
        footer: footer.bottom <= globalThis.innerHeight,
        close: close.contains(
          globalThis.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        ),
      };
    });
    assert.deepEqual(result, { fits: true, body: true, footer: true, close: true });
  };
  try {
    fs.mkdirSync(output, { recursive: true });
    page.on('dialog', (dialog) => dialog.accept());
    page.on('pageerror', () => errors.push('Browser runtime error'));
    await context.route('**/*', async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== origin) return route.abort('blockedbyclient');
      if (url.pathname === '/api/roadmap/structure' && request.method() === 'GET' && structure)
        return route.fulfill({ json: { ...structure, levels }, headers });
      if (url.pathname === '/api/roadmap' && request.method() === 'GET' && levels.length)
        return route.fulfill({ json: levels, headers });
      if (
        url.pathname.startsWith('/api/roadmap/') &&
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method())
      ) {
        let body = request.postDataJSON();
        let routePath = url.pathname;
        const stableRequest = !!body.command;
        if (stableRequest) {
          const c = body.command;
          structure.revision++;
          if (c.type === 'rename-year') {
            const index = structure.years.findIndex((year) => year.id === c.yearId);
            routePath = '/api/roadmap/years/' + (index + 1);
            if (!failYear) structure.years[index].title = c.title;
            body = { title: c.title };
          } else {
            const level = levels.find((level) => level.id === c.levelId);
            assert.ok(level);
            routePath = '/api/roadmap/' + level.levelNumber;
            if (c.type === 'edit-level') body = { title: c.title, description: c.description };
            else if (c.type === 'complete-level') {
              routePath += '/complete';
              body = { confirm: c.confirm };
            } else {
              const cp = level.checkpoints.find(
                (cp) => cp.checkpointIdentity === c.checkpointIdentity,
              );
              assert.ok(cp);
              routePath += '/checkpoints/' + cp.id;
              if (c.type === 'link-goals') {
                routePath += '/goals';
                body = { goalIds: c.goalIds };
              } else body = { completed: c.completed, evidence: c.evidence };
            }
          }
        }
        const reply = (value) =>
          route.fulfill({ json: stableRequest ? { ...structure, levels } : value, headers });
        writes.push({ path: routePath, body });
        const year = routePath.match(/^\/api\/roadmap\/years\/([1-3])$/);
        if (year) {
          if (failYear) {
            failYear = false;
            return route.fulfill({
              status: 400,
              json: {
                code: 'VALIDATION_ERROR',
                message: 'Choose another year title.',
                details: [{ field: 'title', message: 'Choose another year title.' }],
              },
            });
          }
          levels.find((level) => level.levelNumber === (Number(year[1]) - 1) * 4 + 1).yearTitle =
            body.title;
          return reply(levels);
        }
        const match = routePath.match(
          /^\/api\/roadmap\/(\d+)(?:\/checkpoints\/([^/]+)(\/goals)?|\/(complete))?$/,
        );
        assert.ok(match, 'Only approved existing roadmap endpoints');
        const level = levels.find((level) => level.levelNumber === Number(match[1]));
        assert.ok(level);
        if (match[2]) {
          assert.equal(level.status, 'current', 'No locked/completed checkpoint writes');
          const cp = level.checkpoints.find((cp) => cp.id === match[2]);
          assert.ok(cp);
          if (match[3]) {
            cp.goalIds = body.goalIds;
            cp.linkedGoals = body.goalIds.map((id) => {
              const goal = goals.find((goal) => goal.id === id);
              assert.ok(goal);
              return {
                id,
                title: goal.title,
                status: goal.status,
                completedAt: goal.completedAt,
                progress: goal.progress,
                contributionPercent:
                  goal.progress?.mode === 'linked'
                    ? goal.progress.percentage
                    : goal.completedAt
                      ? 100
                      : 0,
              };
            });
            cp.progress = {
              mode: body.goalIds.length ? 'linked' : 'manual',
              total: body.goalIds.length,
              percentage: body.goalIds.length
                ? Math.round(
                    cp.linkedGoals.reduce((sum, goal) => sum + goal.contributionPercent, 0) /
                      body.goalIds.length,
                  )
                : null,
            };
          } else {
            assert.deepEqual(Object.keys(body).sort(), ['completed', 'evidence']);
            cp.completed = body.completed;
            cp.evidence = body.evidence.trim();
            cp.validatedAt = body.completed ? cp.validatedAt || new Date().toISOString() : null;
          }
        } else if (match[4]) {
          assert.equal(level.status, 'current');
          assert.equal(body.confirm, true);
          assert.equal(
            level.checkpoints.filter((cp) => cp.mandatory).every((cp) => cp.completed),
            true,
          );
          level.status = 'completed';
          level.completedAt = new Date().toISOString();
          const next = levels.find(
            (value) => value.levelNumber > level.levelNumber && value.status === 'locked',
          );
          if (next) next.status = 'current';
        } else Object.assign(level, body);
        return reply(level);
      }
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        !/^\/api\/auth\/(flow|login|logout|csrf)$/.test(url.pathname)
      ) {
        unexpected.push(url.pathname);
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(cfg.email);
    await page.getByLabel('Password', { exact: true }).fill(cfg.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data;
    levels = structuredClone(await get('roadmap'));
    structure = await get('roadmap/structure');
    goals = await get('goals');
    const current = levels.find((level) => level.status === 'current'),
      camp = levels.find((level) => level.levelNumber === 0),
      locked = levels.find((level) => level.status === 'locked');
    assert.ok(current && camp && locked);
    await page.goto(origin + '/app/roadmap');
    await page.locator('.camp-chapter').waitFor();
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await check(
          `Roadmap ${width} ${dark ? 'dark' : 'light'}: compact path, Overview and Checkpoints drawer`,
          async () => {
            await page.setViewportSize({ width, height });
            const theme = page.getByRole('switch', { name: 'Dark theme', exact: true });
            if (((await theme.getAttribute('aria-checked')) === 'true') !== dark)
              await theme.click();
            assert.equal(await page.locator('.legend span').count(), 3);
            assert.equal(
              await page.locator('.chapter-node').count(),
              levels.filter((level) => level.levelNumber > 0).length,
            );
            assert.ok(
              (await page.locator('.camp-chapter').boundingBox()).height < 200,
              'Preparation card stays compact',
            );
            assert.equal(
              await page.evaluate(
                () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
              ),
              true,
            );
            await page.screenshot({
              path: path.join(output, `map-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await open(current);
            assert.equal(await drawer.getByRole('tab').count(), 2);
            await geometry();
            assert.equal(await drawer.evaluate((el) => el.matches(':modal')), width <= 760);
            await page.screenshot({
              path: path.join(output, `overview-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
            const layout = await drawer.locator('#chapter-panel-checkpoints').evaluate((panel) => {
              const intro = panel.querySelector(':scope > p'),
                range = globalThis.document.createRange();
              range.selectNodeContents(intro);
              const textBottom = range.getBoundingClientRect().bottom;
              const cards = [...panel.querySelectorAll('.checkpoint-card')];
              const gap = parseFloat(globalThis.getComputedStyle(panel).rowGap);
              const line = parseFloat(globalThis.getComputedStyle(intro).lineHeight);
              return {
                textGap: cards[0].getBoundingClientRect().top - textBottom,
                allowedGap: gap + line,
                collapsed: cards.every(
                  (card) =>
                    card.getBoundingClientRect().height <=
                    card.querySelector(':scope > summary').getBoundingClientRect().height + 3,
                ),
              };
            });
            assert.ok(
              layout.textGap <= layout.allowedGap,
              'Checkpoint cards follow introductory text without stretched grid rows',
            );
            assert.equal(layout.collapsed, true, 'Collapsed disclosures fit their summary content');
            await page.screenshot({
              path: path.join(output, `collapsed-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await checkpoint(current.checkpoints[0]).locator(':scope > summary').click();
            await geometry();
            await page.screenshot({
              path: path.join(output, `checkpoints-${width}-${dark ? 'dark' : 'light'}.png`),
            });
            await close();
          },
        );
      }
    await page.setViewportSize({ width: 1440, height: 900 });
    await check(
      'Year titles expose no tooltip; keyboard editing and Escape remain available',
      async () => {
        const editor = page.locator('.year-card').first().locator('pq-inline-title'),
          title = editor.locator('.title-text');
        await title.hover();
        await title.focus();
        assert.equal(await page.getByRole('tooltip').count(), 0);
        await title.press('Enter');
        await editor.locator('input').waitFor();
        await editor.locator('input').press('Escape');
        assert.equal(await page.getByRole('tooltip').count(), 0);
      },
    );
    await check(
      'Preparation, completed and locked levels open directly with checkpoint restrictions',
      async () => {
        for (const level of [camp, locked]) {
          await open(level);
          await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
          await checkpoint(level.checkpoints[0]).locator(':scope > summary').click();
          assert.equal(
            await drawer.locator('pq-goal-picker').count(),
            level.status !== 'completed' ? level.checkpoints.length : 0,
          );
          assert.equal(await button('Validate checkpoint').count(), 0);
          await close();
        }
      },
    );
    await check(
      'Year inline editing: double-click, no tooltip, required errors, Enter save, Escape and server errors',
      async () => {
        const year = page.locator('.year-card').first(),
          editor = year.locator('pq-inline-title'),
          title =
            levels.find((level) => level.levelNumber === 1).yearTitle || 'Lay the foundations';
        assert.equal(
          await year.getByRole('button', { name: 'Edit year title', exact: true }).count(),
          0,
        );
        await editor.locator('.title-text').hover();
        assert.equal(await page.getByRole('tooltip').count(), 0);
        await editor.locator('.title-text').dblclick();
        const input = editor.getByLabel('Year 1 title', { exact: true });
        assert.equal(await input.inputValue(), title);
        const count = writes.length;
        await input.fill('');
        await input.press('Enter');
        await editor.getByText('Year 1 title is required.', { exact: true }).waitFor();
        assert.equal(writes.length, count);
        await input.fill('Retained unsaved year');
        await input.press('Escape');
        await editor.locator('.title-text').waitFor();
        assert.equal(await editor.locator('.title-text').innerText(), title);
        await editor.locator('.title-text').focus();
        await page.keyboard.press('Enter');
        await input.fill('Synthetic roadmap year');
        await input.press('Enter');
        await editor.locator('.title-text').filter({ hasText: 'Synthetic roadmap year' }).waitFor();
        assert.deepEqual(writes.at(-1).body, { title: 'Synthetic roadmap year' });
        await editor.getByRole('button', { name: 'Edit year 1 title', exact: true }).click();
        await input.fill('Rejected year draft');
        failYear = true;
        await input.press('Enter');
        await editor
          .locator('.pq-field-error')
          .filter({ hasText: 'Choose another year title.' })
          .waitFor();
        assert.equal(await input.inputValue(), 'Rejected year draft');
        assert.equal(await input.getAttribute('aria-invalid'), 'true');
        await input.press('Escape');
      },
    );
    await check(
      'Inline year navigation guards retain declined drafts; touch edit control is available',
      async () => {
        const editor = page.locator('.year-card').first().locator('pq-inline-title');
        await page.setViewportSize({ width: 390, height: 844 });
        await editor.getByRole('button', { name: 'Edit year 1 title', exact: true }).click();
        await editor.getByLabel('Year 1 title', { exact: true }).fill('Do not discard this year');
        await page.setViewportSize({ width: 1440, height: 900 });
        page.removeAllListeners('dialog');
        page.once('dialog', (dialog) => dialog.dismiss());
        await page
          .locator('.sidebar')
          .getByRole('link', { name: 'Dashboard', exact: true })
          .click();
        assert.equal(new URL(page.url()).pathname, '/app/roadmap');
        assert.equal(
          await editor.getByLabel('Year 1 title', { exact: true }).inputValue(),
          'Do not discard this year',
        );
        page.on('dialog', (dialog) => dialog.accept());
        await editor
          .getByRole('button', { name: 'Cancel year 1 title editing', exact: true })
          .click();
        await editor.locator('.title-text').waitFor();
      },
    );
    await check(
      'Level inline editing: field errors, hidden-tab focus, expansion and dirty-close protection',
      async () => {
        await open(current);
        await button('Edit level').click();
        await drawer.getByLabel('Level title', { exact: true }).fill('');
        await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
        await button('Save changes').click();
        await drawer.getByText('Level title is required.', { exact: true }).waitFor();
        assert.equal(
          await drawer
            .getByRole('tab', { name: 'Overview', exact: true })
            .getAttribute('aria-selected'),
          'true',
        );
        await drawer.getByLabel('Level title', { exact: true }).fill('Synthetic level title');
        await button('Expand details').click();
        await button('Collapse details').click();
        page.removeAllListeners('dialog');
        page.once('dialog', (dialog) => dialog.dismiss());
        await button('Close level drawer').click();
        assert.equal(
          await drawer.getByLabel('Level title', { exact: true }).inputValue(),
          'Synthetic level title',
        );
        page.on('dialog', (dialog) => dialog.accept());
        await button('Save changes').click();
        await button('Edit level').waitFor();
        assert.equal(writes.at(-1).body.title, 'Synthetic level title');
        await close();
      },
    );
    await check(
      'Checkpoint linking, search/filter retention, evidence and derived/manual progress stay separate',
      async () => {
        await open(current);
        await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
        const cp = current.checkpoints[0],
          card = checkpoint(cp);
        await card.locator(':scope > summary').click();
        await card.locator('details.manage-goals > summary').click();
        const picker = card.locator('pq-goal-picker');
        await picker.locator('.goal-option').first().waitFor();
        const goal = goals.find(
          (goal) => goal.status !== 'archived' && !cp.goalIds?.includes(goal.id),
        );
        assert.ok(goal);
        await picker.locator('input[data-goal-id="' + goal.id + '"]').check();
        await picker.getByLabel('Search goals', { exact: true }).fill('no matching synthetic goal');
        await picker.getByLabel('Search goals', { exact: true }).fill('');
        assert.equal(
          await picker.locator('input[data-goal-id="' + goal.id + '"]').isChecked(),
          true,
        );
        const archived = goals.find((goal) => goal.status === 'archived');
        if (archived)
          assert.equal(
            await picker.locator('input[data-goal-id="' + archived.id + '"]').isEnabled(),
            true,
          );
        const evidence = card.getByRole('textbox', {
          name: 'Evidence for ' + cp.title,
          exact: true,
        });
        await evidence.fill('Unsaved evidence retained while saving links');
        await card.getByRole('button', { name: 'Cancel', exact: true }).click();
        assert.equal(await evidence.inputValue(), 'Unsaved evidence retained while saving links');
        await picker.locator('input[data-goal-id="' + goal.id + '"]').check();
        const previous = cp.completed;
        await card.getByRole('button', { name: 'Save links', exact: true }).click();
        await card.getByRole('button', { name: 'Save links', exact: true }).waitFor();
        await page.waitForFunction(
          () =>
            !globalThis.document.querySelector(
              'dialog.chapter-drawer [aria-label="Close level drawer"]',
            ).disabled,
        );
        assert.equal(await evidence.inputValue(), 'Unsaved evidence retained while saving links');
        assert.equal(cp.completed, previous);
        await card.getByRole('button', { name: 'Save evidence', exact: true }).click();
        await page.waitForFunction(
          () =>
            !globalThis.document.querySelector(
              'dialog.chapter-drawer [aria-label="Close level drawer"]',
            ).disabled,
        );
        assert.equal(writes.at(-1).body.completed, previous);
        assert.equal(writes.at(-1).body.evidence, 'Unsaved evidence retained while saving links');
        await card
          .getByRole('button', {
            name: cp.completed ? 'Undo validation' : 'Validate checkpoint',
            exact: true,
          })
          .click();
        await page.waitForFunction(
          () =>
            !globalThis.document.querySelector(
              'dialog.chapter-drawer [aria-label="Close level drawer"]',
            ).disabled,
        );
        assert.equal(writes.at(-1).body.completed, !previous);
        await close();
      },
    );
    await check(
      'Level completion requires manual required checkpoints and explicit confirmation',
      async () => {
        await open(current);
        await drawer.getByRole('tab', { name: 'Checkpoints', exact: true }).click();
        for (const cp of current.checkpoints.filter((cp) => cp.mandatory && !cp.completed)) {
          const card = checkpoint(cp);
          if (!(await card.getAttribute('open'))) await card.locator(':scope > summary').click();
          await card.getByRole('button', { name: 'Validate checkpoint', exact: true }).click();
          await page.waitForFunction(
            () =>
              !globalThis.document.querySelector(
                'dialog.chapter-drawer [aria-label="Close level drawer"]',
              ).disabled,
          );
        }
        const complete = button(
          current.levelNumber === 0
            ? 'Complete Preparation Camp'
            : 'Complete level ' + current.levelNumber,
        );
        assert.equal(await complete.isDisabled(), true);
        await drawer
          .getByRole('checkbox', { name: 'I confirm this level is complete.', exact: true })
          .check();
        assert.equal(current.status, 'current');
        await complete.click();
        await drawer
          .getByText('Completed · checkpoint history preserved', { exact: true })
          .waitFor();
        assert.equal(writes.at(-1).body.confirm, true);
        await close();
      },
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    assert.equal(
      digest((await get('backup/export')).data),
      digest(before),
      'Persisted research unchanged',
    );
    fs.writeFileSync(
      path.join(output, 'verification.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          browser: browser.version(),
          cases,
          fixtureWrites: writes.length,
          unexpectedWrites: unexpected,
          researchUnchanged: true,
          errors,
        },
        null,
        2,
      ),
    );
    console.log(
      `PASS: ${cases.length} cases; research unchanged; roadmap writes were browser fixtures.`,
    );
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    try {
      const csrf = await (await context.request.get(origin + '/api/auth/csrf')).json();
      if (csrf.csrfToken)
        await context.request.post(origin + '/api/auth/logout', {
          data: {},
          headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
        });
    } catch {
      /* Own synthetic browser session only. */
    }
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.message).split('\n')[0]);
  process.exitCode = 1;
});
