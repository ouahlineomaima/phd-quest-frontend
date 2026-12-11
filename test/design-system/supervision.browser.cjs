// Normal synthetic login. Real mutations are confined to new test-owned demo records.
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
const output = path.resolve('.artifacts/feature-3.13/review-07');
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
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } }),
    page = await context.newPage();
  const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const prefix = 'UX07 ' + randomUUID().slice(0, 8),
    ownedMeetings = new Set(),
    ownedSupervisors = new Set(),
    checks = [],
    errors = [];
  let before;
  const pass = (text) => {
    checks.push(text);
    console.log('PASS: ' + text);
  };
  fs.mkdirSync(output, { recursive: true });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  const get = async (endpoint) => {
    const response = await context.request.get(origin + '/api/' + endpoint);
    assert.equal(response.ok(), true, 'Synthetic read ' + endpoint);
    return response.json();
  };
  const allowed = (method, endpoint, body) => {
    const parts = endpoint.split('/');
    if (parts[0] === 'auth') return true;
    if (parts[0] === 'supervisors')
      return method === 'POST' && parts.length === 1
        ? body.name.startsWith(prefix)
        : ownedSupervisors.has(parts[1]);
    if (parts[0] === 'supervisor-meetings')
      return method === 'POST' && parts.length === 1
        ? body.title.startsWith(prefix)
        : ownedMeetings.has(parts[1]);
    return false;
  };
  const remember = (endpoint, result) => {
    if (endpoint === 'supervisors') ownedSupervisors.add(result.id);
    if (endpoint === 'supervisor-meetings') ownedMeetings.add(result.id);
    fs.writeFileSync(
      path.join(output, 'test-fixtures.json'),
      JSON.stringify(
        { prefix, meetings: [...ownedMeetings], supervisors: [...ownedSupervisors] },
        null,
        2,
      ),
    );
  };
  const write = async (method, endpoint, body, version, expected = 200) => {
    assert.equal(allowed(method, endpoint, body), true, 'Only test-owned writes');
    const csrf = await get('auth/csrf');
    const response = await context.request.fetch(origin + '/api/' + endpoint, {
      method,
      data: body,
      headers: {
        Origin: origin,
        'X-PhDQ-Auth': '1',
        'X-CSRF-Token': csrf.csrfToken,
        ...(version ? { 'If-Match': JSON.stringify(version) } : {}),
      },
    });
    if (expected >= 400) {
      assert.equal(response.status(), expected);
      return response.json();
    }
    assert.equal(response.ok(), true, 'Owned fixture API write ' + endpoint);
    const result = await response.json();
    if (method === 'POST') remember(endpoint, result);
    return result;
  };
  const modal = page.locator('pq-meeting-editors dialog[open]');
  const ack = async (button, method, endpoint, success = true) => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/' + endpoint && r.request().method() === method,
      ),
      button.click(),
    ]);
    await response.finished();
    assert.equal(response.ok(), success, 'Server acknowledgement ' + endpoint);
    const data = await response.json();
    if (success && method === 'POST') remember(endpoint, data);
    return data;
  };
  const submit = async (label, method, endpoint) => {
    const result = await ack(
      modal.getByRole('button', { name: label, exact: true }),
      method,
      endpoint,
    );
    await modal.waitFor({ state: 'hidden' });
    return result;
  };
  const dismiss = async () => {
    for (let n = 0; n < 6; n++) {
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
    await page.waitForTimeout(200);
  };
  const navigate = async (view) => {
    await page.goto(origin + '/app/supervisor-meetings?view=' + view);
    await page.getByRole('heading', { name: 'Supervision', exact: true }).waitFor();
    await page.locator('#supervision-panel-' + view).waitFor();
  };
  const activeTab = async (label) => {
    await page.getByRole('tab', { name: label, exact: true }).click();
    await page.waitForFunction(
      (label) =>
        [...globalThis.document.querySelectorAll('[role=tab]')].some(
          (el) => el.textContent.trim() === label && el.getAttribute('aria-selected') === 'true',
        ),
      label,
    );
  };
  const geometry = async () => {
    const result = await modal.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        footer = el.querySelector('.pq-modal-footer').getBoundingClientRect(),
        body = el.querySelector('.pq-modal-body');
      return {
        fits:
          r.left >= -1 &&
          r.top >= -1 &&
          r.right <= globalThis.innerWidth + 1 &&
          r.bottom <= globalThis.innerHeight + 1,
        footer: footer.bottom <= globalThis.innerHeight + 1,
        scroll: body.scrollWidth <= body.clientWidth + 1,
      };
    });
    assert.deepEqual(result, { fits: true, footer: true, scroll: true });
  };
  try {
    await context.route('**/*', (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        const endpoint = url.pathname.replace(/^\/api\//, '');
        assert.equal(
          allowed(request.method(), endpoint, request.postDataJSON()),
          true,
          'Browser mutations confined to test-owned records',
        );
      }
      return route.continue();
    });
    await page.goto(origin + '/login');
    await page.getByLabel('Email address', { exact: true }).fill(config.email);
    await page.getByLabel('Password', { exact: true }).fill(config.password);
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL('**/app/dashboard');
    before = (await get('backup/export')).data;
    await navigate('supervisors');
    await page.getByRole('button', { name: 'Add supervisor', exact: true }).click();
    await modal.getByLabel('Name', { exact: true }).fill(prefix + ' Advisor');
    await modal
      .getByLabel('Institution (optional)', { exact: true })
      .fill('Synthetic Research Institute');
    await modal.getByLabel('Email (optional)', { exact: true }).fill('advisor@example.test');
    const supervisor = await submit('Create supervisor', 'POST', 'supervisors');
    const other = await write('POST', 'supervisors', {
      name: prefix + ' Co-advisor',
      role: 'co_supervisor',
      institution: 'Demo University',
    });
    await navigate('upcoming');
    await page.getByRole('button', { name: 'Schedule meeting', exact: true }).click();
    await modal.getByLabel('Meeting title', { exact: true }).fill(prefix + ' Research review');
    await modal.getByLabel('Meeting date and time', { exact: true }).fill(futureDate + 'T14:30');
    await modal.getByRole('checkbox', { name: prefix + ' Advisor', exact: true }).check();
    await modal.getByRole('switch', { name: 'Set planned duration', exact: true }).click();
    await modal.getByLabel('Hours', { exact: true }).fill('1');
    await modal.getByLabel('Minutes', { exact: true }).fill('30');
    await geometry();
    const scheduled = await submit('Schedule meeting', 'POST', 'supervisor-meetings');
    await page.waitForURL((url) => url.pathname === '/app/supervisor-meetings/' + scheduled.id);
    let meeting = await get('supervisor-meetings/' + scheduled.id);
    assert.equal(meeting.plannedDurationMinutes, 90);
    assert.deepEqual(meeting.supervisorIds, [supervisor.id]);
    const goals = await get('goals'),
      levels = await get('roadmap'),
      level = levels[0],
      checkpoint = level.checkpoints[0];
    meeting = await write(
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      {
        notes: {
          agenda: 'Initial agenda',
          discussion: 'Initial discussion',
          feedback: 'Initial feedback',
          decisions: 'Initial decisions',
        },
        goalIds: [goals[0].id],
        checkpointRefs: [
          {
            levelId: level.id,
            levelNumber: level.levelNumber,
            checkpointId: checkpoint.id,
            checkpointIdentity: checkpoint.checkpointIdentity,
          },
        ],
        documents: [{ label: 'Initial reference', url: 'https://example.test/research' }],
      },
      meeting.editVersion,
    );
    await page.reload();
    await page.getByRole('heading', { name: meeting.title, exact: true }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Schedule meeting', exact: true }).count(),
      0,
    );
    assert.equal(
      await page.getByRole('button', { name: 'Refresh meetings', exact: true }).count(),
      0,
    );
    await page.getByRole('button', { name: 'Meeting actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit meeting', exact: true }).click();
    assert.equal(await modal.locator('textarea').count(), 0);
    assert.equal(await modal.locator('pq-goal-picker').count(), 0);
    await modal
      .getByLabel('Meeting title', { exact: true })
      .fill(prefix + ' Research review edited');
    await submit('Save changes', 'PATCH', 'supervisor-meetings/' + meeting.id);
    let saved = await get('supervisor-meetings/' + meeting.id);
    for (const field of ['notes', 'goalIds', 'checkpointRefs', 'documents', 'actions'])
      assert.deepEqual(saved[field], meeting[field], 'Metadata keeps ' + field);
    meeting = saved;
    pass(
      'supervisor creation, metadata-only scheduling/editing and shared duration persist without unrelated-field changes',
    );
    for (const [key, label] of [
      ['agenda', 'Agenda'],
      ['discussion', 'Discussion notes'],
      ['feedback', 'Supervisor feedback'],
      ['decisions', 'Decisions'],
    ]) {
      await page.getByRole('button', { name: 'Edit ' + label.toLowerCase(), exact: true }).click();
      assert.equal(await modal.locator('textarea').count(), 1);
      assert.equal(await modal.getByLabel('Meeting title', { exact: true }).count(), 0);
      await modal.getByLabel(label, { exact: true }).fill('Updated ' + label);
      const prior = await get('supervisor-meetings/' + meeting.id);
      const request = page.waitForRequest(
        (r) =>
          r.method() === 'PATCH' &&
          new URL(r.url()).pathname === '/api/supervisor-meetings/' + meeting.id,
      );
      await submit('Save changes', 'PATCH', 'supervisor-meetings/' + meeting.id);
      const body = (await request).postDataJSON();
      assert.deepEqual(Object.keys(body), ['notes']);
      assert.deepEqual(Object.keys(body.notes), [key]);
      saved = await get('supervisor-meetings/' + meeting.id);
      assert.equal(saved.notes[key], 'Updated ' + label);
      for (const otherKey of Object.keys(saved.notes))
        if (otherKey !== key) assert.equal(saved.notes[otherKey], prior.notes[otherKey]);
      for (const field of ['goalIds', 'checkpointRefs', 'documents', 'actions'])
        assert.deepEqual(saved[field], prior[field]);
    }
    pass(
      'all four dedicated note editors save only the advertised field and preserve other notes/connections',
    );
    await page.getByRole('button', { name: 'Edit agenda', exact: true }).click();
    await modal.getByLabel('Agenda', { exact: true }).fill('Retained stale agenda draft');
    const concurrent = await get('supervisor-meetings/' + meeting.id);
    await write(
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      { notes: { feedback: 'Concurrent synthetic feedback' } },
      concurrent.editVersion,
    );
    await ack(
      modal.getByRole('button', { name: 'Save changes', exact: true }),
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      false,
    );
    await modal.locator('pq-stale-conflict').waitFor();
    assert.equal(
      await modal.getByLabel('Agenda', { exact: true }).inputValue(),
      'Retained stale agenda draft',
    );
    assert.equal(
      (await get('supervisor-meetings/' + meeting.id)).notes.feedback,
      'Concurrent synthetic feedback',
    );
    const refresh = page.waitForResponse(
      (r) =>
        r.request().method() === 'GET' &&
        new URL(r.url()).pathname === '/api/supervisor-meetings/' + meeting.id,
    );
    await modal.getByRole('button', { name: 'Close editor', exact: true }).click();
    await refresh;
    await dismiss();
    pass(
      'stale contextual updates are rejected, retain the draft and refresh only after explicit cancellation',
    );
    await activeTab('Actions');
    await page.getByRole('button', { name: 'Add preparation action', exact: true }).click();
    await modal.getByRole('heading', { name: 'Add preparation action', exact: true }).waitFor();
    assert.equal(
      await modal.getByRole('combobox', { name: 'Action phase', exact: true }).count(),
      0,
    );
    await modal.getByLabel('Action title', { exact: true }).fill(prefix + ' Prepare outline');
    await modal
      .locator('summary')
      .filter({ hasText: /^Linked tasks/ })
      .click();
    const taskPicker = modal.locator('pq-task-links-picker');
    await taskPicker.getByRole('button', { name: 'Pending', exact: true }).click();
    await taskPicker.locator('input[data-task-ref]').first().check();
    await submit('Create action', 'POST', 'supervisor-meetings/' + meeting.id + '/actions');
    let detail = await get('supervisor-meetings/' + meeting.id),
      prep = detail.actions.find((a) => a.title === prefix + ' Prepare outline');
    assert.equal(prep.phase, 'pre_meeting');
    assert.equal(prep.progress.percentage, 0);
    await page.getByRole('button', { name: 'Add follow-up action', exact: true }).click();
    await modal.getByRole('heading', { name: 'Add follow-up action', exact: true }).waitFor();
    assert.equal(
      await modal.getByRole('combobox', { name: 'Action phase', exact: true }).count(),
      0,
    );
    await modal.getByLabel('Action title', { exact: true }).fill(prefix + ' Share decisions');
    await submit('Create action', 'POST', 'supervisor-meetings/' + meeting.id + '/actions');
    const prepCard = page.locator('pq-meeting-action').filter({
      has: page.getByRole('heading', { name: prefix + ' Prepare outline', exact: true }),
    });
    await ack(
      prepCard.getByRole('button', { name: 'Complete action', exact: true }),
      'PATCH',
      'supervisor-meetings/' + meeting.id + '/actions/' + prep.id,
    );
    detail = await get('supervisor-meetings/' + meeting.id);
    prep = detail.actions.find((a) => a.id === prep.id);
    assert.equal(prep.status, 'completed');
    assert.equal(prep.progress.percentage, 0);
    assert.equal(
      detail.actions.find((a) => a.title === prefix + ' Share decisions').phase,
      'post_meeting',
    );
    pass(
      'preparation/follow-up editors lock the contextual phase; manual completion remains independent of task progress and XP',
    );
    await activeTab('Connections');
    const connection = page.locator('pq-meeting-connections');
    await connection.locator('details > summary').first().click();
    const goalPicker = connection.locator('pq-goal-picker');
    await goalPicker.locator('input[type=checkbox]').nth(1).check();
    await connection.getByText('Unsaved changes', { exact: true }).waitFor();
    page.removeAllListeners('dialog');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('link', { name: 'Back to Supervision', exact: true }).click();
    assert.equal(new URL(page.url()).pathname, '/app/supervisor-meetings/' + meeting.id);
    page.on('dialog', (dialog) => dialog.accept());
    const failure = (route) =>
      route.fulfill({ status: 500, json: { message: 'Synthetic connection save failure' } });
    await context.route('**/api/supervisor-meetings/' + meeting.id, failure);
    await ack(
      connection.getByRole('button', { name: 'Save links', exact: true }),
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      false,
    );
    await connection.getByRole('alert').first().waitFor();
    const contextualSave = connection.getByRole('button', { name: 'Save links', exact: true });
    await contextualSave.scrollIntoViewIfNeeded();
    assert.equal(
      await contextualSave.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(
          globalThis.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        );
      }),
      true,
      'Floating errors leave contextual save actions usable',
    );
    assert.equal(await goalPicker.locator('input[type=checkbox]').nth(1).isChecked(), true);
    await context.unroute('**/api/supervisor-meetings/' + meeting.id, failure);
    await connection.getByRole('button', { name: 'Cancel', exact: true }).click();
    await goalPicker.locator('input[type=checkbox]:checked').first().waitFor();
    await connection.locator('.link-toolbar button[type=submit]:disabled').waitFor();
    assert.equal(
      await connection.getByRole('button', { name: 'Save links', exact: true }).isDisabled(),
      true,
    );
    await goalPicker.locator('input[type=checkbox]').nth(1).check();
    await connection
      .locator('summary')
      .filter({ hasText: /^Roadmap checkpoints/ })
      .click();
    await connection.locator('pq-checkpoint-picker input[type=checkbox]').nth(1).check();
    await connection
      .locator('summary')
      .filter({ hasText: /^Supporting documents/ })
      .click();
    await connection.getByRole('button', { name: 'Add document link', exact: true }).click();
    await connection.locator('.document').nth(1).waitFor();
    await connection
      .getByLabel('Document label', { exact: true })
      .last()
      .fill('Additional synthetic reference');
    await connection
      .getByLabel('Document URL', { exact: true })
      .last()
      .fill('https://example.test/additional');
    const priorConnections = await get('supervisor-meetings/' + meeting.id);
    await ack(
      connection.getByRole('button', { name: 'Save links', exact: true }),
      'PATCH',
      'supervisor-meetings/' + meeting.id,
    );
    await connection.getByText('Saved connections', { exact: true }).waitFor();
    saved = await get('supervisor-meetings/' + meeting.id);
    assert.equal(saved.goalIds.length, 2);
    assert.equal(saved.checkpointRefs.length, 2);
    assert.equal(saved.documents.length, 2);
    assert.deepEqual(saved.checkpointRefs[0], priorConnections.checkpointRefs[0]);
    assert.ok(saved.checkpointRefs.every((ref) => ref.levelId && ref.checkpointIdentity));
    assert.deepEqual(saved.notes, priorConnections.notes);
    const actionValues = (rows) => rows.map(({ meetingVersion: _, ...values }) => values);
    assert.deepEqual(actionValues(saved.actions), actionValues(priorConnections.actions));
    const invalidIdentity = await write(
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      {
        checkpointRefs: saved.checkpointRefs.map((ref, index) =>
          index === 0 ? { ...ref, checkpointIdentity: randomUUID() } : ref,
        ),
      },
      saved.editVersion,
      400,
    );
    assert.match(invalidIdentity.message, /checkpoint was replaced/i);
    assert.deepEqual(
      (await get('supervisor-meetings/' + meeting.id)).checkpointRefs,
      saved.checkpointRefs,
    );
    await page.reload();
    await activeTab('Connections');
    await page.getByRole('link', { name: 'Additional synthetic reference', exact: true }).waitFor();
    pass(
      'embedded links/documents preserve stable identities, failed drafts, route protection, cancellation and save/reload persistence',
    );
    // Create enough owned history/actions to exercise real list pagination.
    for (let i = 1; i <= 11; i++) {
      let row = await write('POST', 'supervisor-meetings', {
        title: prefix + ' History ' + String(i).padStart(2, '0'),
        scheduledAt: '2024-01-' + String(i).padStart(2, '0') + 'T10:00:00Z',
        supervisorIds: [supervisor.id],
      });
      if (i === 11)
        await write('PATCH', 'supervisor-meetings/' + row.id + '/archive', {}, row.editVersion);
      else if (i !== 10)
        await write(
          'PATCH',
          'supervisor-meetings/' + row.id + '/status',
          { status: i === 9 ? 'cancelled' : 'completed' },
          row.editVersion,
        );
    }
    for (let i = 1; i <= 10; i++) {
      detail = await get('supervisor-meetings/' + meeting.id);
      await write(
        'POST',
        'supervisor-meetings/' + meeting.id + '/actions',
        {
          title: prefix + ' Follow-up ' + String(i).padStart(2, '0'),
          phase: 'post_meeting',
          status: 'pending',
        },
        detail.editVersion,
      );
    }
    await navigate('history');
    await page.getByLabel('Search meetings', { exact: true }).fill(prefix);
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('.meeting-card').length === 10,
    );
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await page.getByText('Page 2 of 2', { exact: true }).waitFor();
    assert.equal(await page.locator('.meeting-card').count(), 1);
    const destination = await page.locator('.meeting-card').first().getAttribute('href');
    await page.locator('.meeting-card').first().click();
    await page.getByRole('link', { name: 'Back to Supervision', exact: true }).click();
    await page.getByText('Page 2 of 2', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Search meetings', { exact: true }).inputValue(), prefix);
    assert.ok(destination.includes('page=2'));
    await page.getByLabel('Meetings per page', { exact: true }).selectOption('20');
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('.meeting-card').length === 11,
    );
    await page
      .getByRole('group', { name: 'Meeting status filters', exact: true })
      .getByRole('button', { name: 'Archived', exact: true })
      .click();
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('.meeting-card').length === 1,
    );
    assert.ok((await page.locator('.meeting-card').innerText()).includes('Archived'));
    await page
      .getByRole('group', { name: 'Meeting status filters', exact: true })
      .getByRole('button', { name: 'All', exact: true })
      .click();
    await page.getByLabel('Supervisor filter', { exact: true }).selectOption(other.id);
    await page.locator('.meeting-card').waitFor({ state: 'hidden' });
    await page.getByLabel('Supervisor filter', { exact: true }).selectOption('');
    await page.getByLabel('Search meetings', { exact: true }).fill(prefix + ' Advisor');
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('.meeting-card').length === 11,
    );
    await page.getByLabel('Search meetings', { exact: true }).fill(prefix);
    pass(
      'meeting search by title/supervisor, status/archive semantics, supervisor filtering and history pagination survive details navigation',
    );
    await activeTab('All actions');
    await page.locator('.advanced-filters > summary').click();
    await page.getByLabel('Action meeting filter', { exact: true }).selectOption(meeting.id);
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('pq-meeting-action').length === 10,
    );
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await page.getByText('Page 2 of 2', { exact: true }).waitFor();
    await page.getByLabel('Actions per page', { exact: true }).selectOption('50');
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('pq-meeting-action').length === 11,
    );
    await page
      .getByRole('group', { name: 'Meeting action status filters', exact: true })
      .getByRole('button', { name: 'Completed', exact: true })
      .click();
    await page.waitForFunction(
      () => globalThis.document.querySelectorAll('pq-meeting-action').length === 1,
    );
    await page
      .getByRole('group', { name: 'Meeting action status filters', exact: true })
      .getByRole('button', { name: 'All', exact: true })
      .click();
    pass('action chips, advanced filters and 10/20/50 pagination filter/sort before slicing');
    const removeRow = (await get('supervisor-meetings/' + meeting.id)).actions.find(
      (a) => a.title === prefix + ' Follow-up 03',
    );
    const removeCard = page
      .locator('pq-meeting-action')
      .filter({ has: page.getByRole('heading', { name: removeRow.title, exact: true }) });
    await removeCard.getByRole('button', { name: 'Remove meeting action', exact: true }).click();
    await submit(
      'Remove action',
      'DELETE',
      'supervisor-meetings/' + meeting.id + '/actions/' + removeRow.id,
    );
    assert.equal(
      (await get('supervisor-meetings/' + meeting.id)).actions.some((a) => a.id === removeRow.id),
      false,
    );
    pass('compact action removal requires an explicit intent-labelled confirmation');
    await navigate('supervisors');
    const profile = page
      .locator('.supervisor-card')
      .filter({ has: page.getByRole('heading', { name: prefix + ' Advisor', exact: true }) });
    await profile.getByRole('button', { name: 'Supervisor actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Archive supervisor', exact: true }).click();
    await submit('Archive supervisor', 'PATCH', 'supervisors/' + supervisor.id + '/archive');
    await page
      .getByRole('group', { name: 'Supervisor status filters', exact: true })
      .getByRole('button', { name: 'Archived', exact: true })
      .click();
    await profile.waitFor();
    assert.equal(
      await profile.getByRole('button', { name: 'Supervisor actions', exact: true }).count(),
      0,
    );
    await write(
      'POST',
      'supervisor-meetings',
      {
        title: prefix + ' Rejected archived supervisor',
        scheduledAt: futureDate + 'T10:00:00Z',
        supervisorIds: [supervisor.id],
      },
      undefined,
      400,
    );
    await page.goto(origin + '/app/supervisor-meetings/' + meeting.id);
    await page
      .getByRole('heading', { name: prefix + ' Research review edited', exact: true })
      .waitFor();
    assert.ok((await page.locator('.supervisor-chips').innerText()).includes(prefix + ' Advisor'));
    await page.getByRole('button', { name: 'Meeting actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit meeting', exact: true }).click();
    await modal
      .getByRole('checkbox', { name: prefix + ' Advisor (archived historical link)', exact: true })
      .waitFor();
    assert.equal(
      await modal
        .getByRole('checkbox', {
          name: prefix + ' Advisor (archived historical link)',
          exact: true,
        })
        .isChecked(),
      true,
    );
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    pass(
      'supervisor chips/menus archive safely, retain historical associations and reject new archived selections',
    );
    await dismiss();
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [390, 844],
    ])
      for (const dark of [true, false]) {
        await page.setViewportSize({ width, height });
        await theme(dark);
        await navigate('history');
        await page.getByLabel('Search meetings', { exact: true }).fill(prefix);
        await page.locator('.meeting-card').first().waitFor();
        await page.waitForTimeout(200);
        assert.equal(
          await page.evaluate(
            () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1,
          ),
          true,
        );
        await page.screenshot({
          path: path.join(output, 'history-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await activeTab('Supervisors');
        await page.locator('.supervisor-card').first().waitFor();
        await page.screenshot({
          path: path.join(
            output,
            'supervisors-' + width + '-' + (dark ? 'dark' : 'light') + '.png',
          ),
        });
        await activeTab('All actions');
        await page.locator('pq-meeting-action').first().waitFor();
        await page.screenshot({
          path: path.join(output, 'actions-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await page.goto(origin + '/app/supervisor-meetings/' + meeting.id);
        await page
          .getByRole('heading', { name: prefix + ' Research review edited', exact: true })
          .waitFor();
        await page.screenshot({
          path: path.join(output, 'notes-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await activeTab('Connections');
        await connection.locator('details > summary').first().click();
        await connection.locator('pq-goal-picker input[type=checkbox]').first().waitFor();
        await page.screenshot({
          path: path.join(
            output,
            'connections-' + width + '-' + (dark ? 'dark' : 'light') + '.png',
          ),
        });
        await activeTab('Notes');
        await page.getByRole('button', { name: 'Edit agenda', exact: true }).click();
        await geometry();
        await page.screenshot({
          path: path.join(output, 'editor-' + width + '-' + (dark ? 'dark' : 'light') + '.png'),
        });
        await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      }
    await page.getByRole('button', { name: 'Meeting actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Archive meeting', exact: true }).click();
    const beforeArchive = await get('supervisor-meetings/' + meeting.id);
    await submit('Archive meeting', 'PATCH', 'supervisor-meetings/' + meeting.id + '/archive');
    await page.getByText('Archived / read-only', { exact: true }).waitFor();
    const afterArchive = await get('supervisor-meetings/' + meeting.id);
    for (const field of ['notes', 'goalIds', 'checkpointRefs', 'documents'])
      assert.deepEqual(afterArchive[field], beforeArchive[field]);
    await write(
      'PATCH',
      'supervisor-meetings/' + meeting.id,
      { notes: { agenda: 'Rejected archived edit' } },
      afterArchive.editVersion,
      409,
    );
    pass('meeting archival retains notes/connections and refuses further mutations');
    assert.deepEqual(errors, []);
    pass(
      'dark/light desktop, small-laptop/mobile layouts, fixed modal chrome and global notifications; no browser errors',
    );
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    console.error('Primary check failure: ' + String(error.stack));
    throw error;
  } finally {
    try {
      await context.unrouteAll({ behavior: 'ignoreErrors' });
      for (const id of ownedMeetings) {
        const row = await get('supervisor-meetings/' + id);
        if (!row.archivedAt)
          await write('PATCH', 'supervisor-meetings/' + id + '/archive', {}, row.editVersion);
      }
      for (const id of ownedSupervisors) {
        const row = (await get('supervisors?archived=all')).find((s) => s.id === id);
        if (!row.archivedAt)
          await write('PATCH', 'supervisors/' + id + '/archive', {}, row.editVersion);
      }
      if (before) {
        const after = (await get('backup/export')).data;
        for (const [section, rows] of Object.entries(before)) {
          const ids = new Set(rows.map((r) => r.id));
          assert.deepEqual(
            after[section].filter((row) => ids.has(row.id)),
            rows,
            'Pre-existing ' + section + ' unchanged',
          );
        }
        pass(
          'all pre-existing synthetic research, notes, history, XP, streaks, timers and associations unchanged',
        );
      }
      fs.writeFileSync(
        path.join(output, 'verification.json'),
        JSON.stringify(
          {
            checks,
            archivedMeetings: ownedMeetings.size,
            archivedSupervisors: ownedSupervisors.size,
          },
          null,
          2,
        ),
      );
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
