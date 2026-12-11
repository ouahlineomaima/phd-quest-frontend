// Read-only research checks: all non-auth browser mutations are blocked.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { configuration, ownedDatabase, URI } = require(
  path.join(backend, 'scripts/ux-demo/config.cjs'),
);
const { MongoClient } = require(path.join(backend, 'node_modules/mongoose')).mongo;
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const origin = 'http://localhost:4200',
  output = path.resolve('.artifacts/feature-3.13/review-07');
async function main() {
  const config = configuration(),
    mongo = await new MongoClient(URI).connect();
  await ownedDatabase(mongo, config);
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
    context = await browser.newContext({ viewport: { width: 1280, height: 600 } }),
    page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('dialog', (dialog) => dialog.accept());
  const writes = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true);
    return response.json();
  };
  const selected = async (id) => page.locator('#' + id + '[aria-selected=true]').waitFor();
  try {
    await context.route('**/*', (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        !url.pathname.startsWith('/api/auth/')
      ) {
        writes.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    const before = (await get('backup/export')).data,
      meetings = (await get('supervisor-meetings?archived=all')).items,
      meeting = meetings.find((row) => !row.archivedAt);
    assert.ok(meeting, 'Existing active synthetic meeting');
    await page.goto(
      origin + '/app/supervisor-meetings/' + meeting.id + '?view=history&status=all&page=2&size=10',
    );
    await page.getByRole('heading', { name: meeting.title, exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Notes', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await selected('meeting-tab-actions');
    await page.keyboard.press('End');
    await selected('meeting-tab-connections');
    await page.keyboard.press('Home');
    await selected('meeting-tab-notes');
    await page.getByRole('button', { name: 'Edit agenda', exact: true }).click();
    const modal = page.locator('pq-meeting-editors dialog[open]');
    await modal.getByLabel('Agenda', { exact: true }).fill('Unsaved keyboard-only synthetic draft');
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.keyboard.press('Escape');
    assert.equal(await modal.isVisible(), true);
    assert.equal(
      await modal.getByLabel('Agenda', { exact: true }).inputValue(),
      'Unsaved keyboard-only synthetic draft',
    );
    page.on('dialog', (dialog) => dialog.accept());
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await page.getByRole('tab', { name: 'Connections', exact: true }).click();
    await selected('meeting-tab-connections');
    const connection = page.locator('pq-meeting-connections');
    await connection.locator('details > summary').first().click();
    const checkbox = connection.locator('pq-goal-picker input[type=checkbox]').first();
    await checkbox.setChecked(!(await checkbox.isChecked()));
    await connection.getByText('Unsaved changes', { exact: true }).waitFor();
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('tab', { name: 'Connections', exact: true }).focus();
    await page.keyboard.press('ArrowLeft');
    await selected('meeting-tab-connections');
    page.on('dialog', (dialog) => dialog.accept());
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page
      .getByRole('navigation', { name: 'Breadcrumb', exact: true })
      .getByRole('link', { name: 'Supervision', exact: true })
      .click();
    assert.equal(new URL(page.url()).pathname, '/app/supervisor-meetings/' + meeting.id);
    page.on('dialog', (dialog) => dialog.accept());
    await connection.getByRole('button', { name: 'Cancel', exact: true }).click();
    await connection.locator('.link-toolbar button[type=submit]:disabled').waitFor();
    await page
      .getByRole('navigation', { name: 'Breadcrumb', exact: true })
      .getByRole('link', { name: 'Supervision', exact: true })
      .click();
    await page.getByRole('heading', { name: 'Supervision', exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('page'), '2');
    await page.getByRole('tab', { name: 'Meeting history', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await selected('supervision-tab-actions');
    await page.keyboard.press('End');
    await selected('supervision-tab-supervisors');
    await page
      .getByRole('group', { name: 'Supervisor status filters', exact: true })
      .getByRole('button', { name: 'All', exact: true })
      .focus();
    await page.keyboard.press('Enter');
    await page
      .locator('pq-status-chips button[aria-pressed=true]')
      .filter({ hasText: 'All' })
      .waitFor();
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    assert.deepEqual((await get('backup/export')).data, before);
    fs.writeFileSync(
      path.join(output, 'accessibility-verification.json'),
      JSON.stringify(
        {
          pass: 4,
          checks: [
            'arrow/Home/End section navigation and keyboard chips',
            'Escape and tab dismissal retain unsaved drafts when declined',
            'breadcrumb returns to the saved page after explicit cancellation',
            'no research mutations or browser errors; original records unchanged',
          ],
        },
        null,
        2,
      ),
    );
    const csrf = await get('auth/csrf');
    await context.request.post(origin + '/api/auth/logout', {
      data: {},
      headers: { Origin: origin, 'X-PhDQ-Auth': '1', 'X-CSRF-Token': csrf.csrfToken },
    });
    console.log('PASS: 4 read-only keyboard, dismissal, breadcrumb-state and preservation checks.');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'accessibility-failure.png') }).catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(String(error.stack));
  process.exitCode = 1;
});
