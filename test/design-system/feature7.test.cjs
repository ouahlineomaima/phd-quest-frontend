const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { signal } = require('@angular/core');
const { HttpErrorResponse } = require('@angular/common/http');
const { Subject } = require('rxjs');
const root = path.resolve(__dirname, '../../src');
Module._extensions['.ts'] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    file,
  );
const load = (f) => require(path.join(root, f));
const { Popover } = load('app/shared/components/popover.ts');
const { PlanningEditor } = load('app/features/weekly-plan/components/planning-editor.ts');

test('Feature 7 searchable menu preserves Home/End editing and option/Escape navigation', (t) => {
  const saved = { HTMLElement: global.HTMLElement, document: global.document };
  class Element {
    constructor(tagName) {
      this.tagName = tagName;
    }
  }
  global.HTMLElement = Element;
  global.document = { activeElement: null };
  t.after(() => {
    global.HTMLElement = saved.HTMLElement;
    global.document = saved.document;
  });
  const p = Object.create(Popover.prototype);
  p.kind = () => 'menu';
  let focused = -1,
    prevented = 0,
    closed;
  const items = [0, 1].map((i) => ({ focus: () => (focused = i) }));
  p.items = () => items;
  p.close = (value) => (closed = value);
  const input = new Element('INPUT');
  global.document.activeElement = input;
  for (const key of ['Home', 'End'])
    p.key({ key, target: input, preventDefault: () => prevented++, stopPropagation() {} });
  assert.equal(prevented, 0);
  assert.equal(focused, -1);
  p.key({ key: 'ArrowDown', target: input, preventDefault: () => prevented++ });
  assert.equal(focused, 0);
  global.document.activeElement = items[0];
  p.key({ key: 'End', target: new Element('BUTTON'), preventDefault: () => prevented++ });
  assert.equal(focused, 1);
  p.key({ key: 'Escape', target: input, preventDefault() {}, stopPropagation() {} });
  assert.equal(closed, true);
});

function editor(t) {
  const e = Object.create(PlanningEditor.prototype),
    pending = new Subject(),
    confirmation = new Subject();
  for (const [key, value] of Object.entries({
    request: { kind: 'goal-action', goalAction: 'complete', requestId: 'request-a' },
    sourceGoal: {
      id: 'goal-a',
      editVersion: 'v1',
      scope: 'research',
      type: 'research',
      weekId: null,
      month: null,
    },
    preview: null,
    lastProjection: null,
    error: '',
    stale: false,
    loading: false,
    busy: false,
    dirty: false,
    checkingProof: false,
    mutationUncertain: false,
  }))
    e[key] = signal(value);
  e.compactGoalAction = () => true;
  e.internalProtocol = () => true;
  e.taskLinksOnly = () => false;
  e.source = signal(null);
  e.validation = () => ({ validate: () => true, serverErrors() {} });
  e.accountAlive = () => true;
  e.destroy = { destroyed: false, onDestroy: () => () => {} };
  e.command = () => ({
    kind: 'goal-action',
    goalAction: 'complete',
    requestId: e.request().requestId,
    goalId: e.sourceGoal().id,
    goalVersion: e.sourceGoal().editVersion,
  });
  e.fail = (error) => {
    e.error.set(error.message);
    e.stale.set(error.code === 'STALE_PREVIEW');
  };
  let previews = 0,
    confirms = 0,
    closes = 0,
    accepted = 0;
  const feedback = [];
  e.toasts = { show: (...message) => feedback.push(message) };
  e.api = {
    request: e.request,
    details: signal(null),
    preview: () => {
      previews++;
      return pending;
    },
    confirm: () => {
      confirms++;
      return confirmation;
    },
    accept: () => accepted++,
  };
  e.contextRequest = undefined;
  e.goalScroll = new Map();
  e.dialog = () => ({ nativeElement: { close: () => closes++ } });
  e.opener = { isConnected: true, getClientRects: () => [1], matches: () => false, focus() {} };
  const frame = global.requestAnimationFrame;
  global.requestAnimationFrame = (cb) => {
    cb();
    return 1;
  };
  t.after(() => (global.requestAnimationFrame = frame));
  return {
    e,
    pending,
    confirmation,
    counts: () => ({ previews, confirms, closes }),
    feedback,
    accepted: () => accepted,
    preview: () => ({
      canConfirm: true,
      command: e.command(),
      digest: 'digest-a',
      revision: 7,
      issues: [],
      plans: [],
      changes: ['Validate goal'],
    }),
  };
}

test('Feature 7 explicit goal intent executes the internal protocol once without another confirmation', (t) => {
  const f = editor(t);
  f.e.submit();
  f.e.submit();
  assert.equal(f.e.loading(), true);
  assert.deepEqual(f.counts(), { previews: 1, confirms: 0, closes: 0 });
  f.pending.next(f.preview());
  assert.equal(f.e.loading(), false);
  assert.equal(f.e.preview(), null);
  assert.equal(
    f.e.lastProjection(),
    null,
    'internal proofs never become visible review/workload state',
  );
  assert.equal(f.counts().confirms, 1);
  f.e.confirm();
  f.e.confirm();
  assert.equal(f.counts().confirms, 1);
  assert.equal(f.e.busy(), true);
});

test('Feature 7 validation cancels pending preview and ignores late/replaced requests', (t) => {
  const f = editor(t);
  f.e.submit();
  f.e.cancel();
  assert.equal(f.counts().closes, 1);
  assert.equal(f.e.loading(), false);
  assert.equal(f.e.request(), null);
  f.pending.next({ canConfirm: true });
  assert.equal(f.e.preview(), null);
  assert.equal(f.counts().confirms, 0);
  const g = editor(t);
  g.e.submit();
  g.e.request.set({ kind: 'goal-action', goalAction: 'complete', requestId: 'replacement' });
  g.pending.next(g.preview());
  assert.equal(g.e.preview(), null);
  assert.equal(g.counts().confirms, 0);
});

test('Feature 7 validation blocks stale, ineligible, loading and differently bound previews', (t) => {
  const f = editor(t);
  f.e.preview.set(f.preview());
  f.e.stale.set(true);
  f.e.confirm();
  f.e.stale.set(false);
  f.e.loading.set(true);
  f.e.confirm();
  f.e.loading.set(false);
  f.e.preview.set({ ...f.preview(), canConfirm: false });
  f.e.confirm();
  f.e.preview.set({ ...f.preview(), command: { ...f.e.command(), requestId: 'old-request' } });
  f.e.confirm();
  assert.equal(f.counts().confirms, 0);
  f.e.preview.set(null);
  f.e.submit();
  f.pending.error(Object.assign(new Error('stale'), { code: 'STALE_PREVIEW' }));
  assert.equal(f.e.stale(), true);
  assert.equal(f.e.preview(), null);
  assert.equal(f.e.loading(), false);
});

test('Feature 7 goal blockers, consequential changes and changed drafts stop before mutation', (t) => {
  const { planningPreviewDecision } = load('app/features/weekly-plan/models/planning.models.ts');
  const f = editor(t),
    preview = f.preview();
  for (const blocked of [
    { ...preview, canConfirm: false },
    { ...preview, issues: [{ code: 'GOAL_PERIOD_CONFLICT', id: 'g', message: 'Resolve period' }] },
    { ...preview, plans: [{}] },
    {
      ...preview,
      command: { ...preview.command, goalResolutions: [{ goalId: 'a', action: 'promote' }] },
    },
  ]) {
    const g = editor(t);
    g.e.submit();
    g.pending.next(blocked);
    assert.equal(g.counts().confirms, 0);
    assert.equal(g.e.preview(), blocked);
  }
  assert.match(
    planningPreviewDecision(
      {
        ...preview,
        command: {
          ...preview.command,
          kind: 'edit-goal',
          goal: { scope: 'monthly', month: '2026-12' },
        },
      },
      { scope: 'research' },
    ),
    /scope or period/,
  );
  f.e.submit();
  f.e.sourceGoal.set({ id: 'goal-a', editVersion: 'changed' });
  f.pending.next(preview);
  assert.equal(f.counts().confirms, 0);
  assert.match(f.e.error(), /draft changed/);
});

test('Feature 7 contextual errors never duplicate toasts and ambiguous confirmations cannot be repeated', (t) => {
  const f = editor(t);
  PlanningEditor.prototype.fail.call(
    f.e,
    new HttpErrorResponse({ status: 400, error: { message: 'Fix the goal title' } }),
  );
  assert.match(f.e.error(), /Fix the goal title/);
  assert.deepEqual(f.feedback, []);
  f.e.submit();
  f.pending.next(f.preview());
  f.confirmation.error({ status: 503, message: 'Unknown outcome' });
  assert.equal(f.e.mutationUncertain(), true);
  f.e.review();
  f.e.confirm();
  f.e.submit();
  assert.equal(f.counts().previews, 1);
  assert.equal(f.counts().confirms, 1);
  assert.deepEqual(f.feedback, []);
});

test('Feature 7 ordinary task/plan/rescheduling/workload proofs never enter visible decision state', (t) => {
  for (const kind of [
    'create-task',
    'edit-task',
    'move-task',
    'create-plan',
    'edit-plan',
    'workload',
  ]) {
    const f = editor(t);
    f.e.request.set({ kind, requestId: 'request-a' });
    f.e.sourceGoal.set(null);
    f.e.compactGoalAction = () => false;
    f.e.command = () => ({
      kind,
      requestId: 'request-a',
      ...(kind === 'workload'
        ? { workload: [{ weekId: '2030-01-06', capacityMinutes: 420 }] }
        : {}),
    });
    let renders = 0;
    const set = f.e.preview.set;
    f.e.preview.set = (value) => {
      if (value) renders++;
      set(value);
    };
    f.e.review();
    f.e.review();
    assert.equal(f.counts().previews, 1);
    f.pending.next({ ...f.preview(), plans: [{ weekId: '2030-01-06' }] });
    assert.equal(f.counts().confirms, 1, kind);
    assert.equal(renders, 0, kind);
    assert.equal(f.e.lastProjection(), null);
    f.e.confirm();
    assert.equal(f.counts().confirms, 1, 'no visible confirmation button is involved');
  }
});

test('Feature 7 supplementary workload and goal decisions remain explicit', (t) => {
  const { planningPreviewDecision } = load('app/features/weekly-plan/models/planning.models.ts');
  const f = editor(t),
    p = f.preview();
  assert.match(
    planningPreviewDecision(
      {
        ...p,
        command: {
          kind: 'edit-task',
          requestId: 'request-a',
          workload: [{ weekId: '2030-01-06', capacityMinutes: 400 }],
        },
      },
      null,
    ),
    /consequential/,
  );
  assert.equal(
    planningPreviewDecision(
      {
        ...p,
        command: {
          kind: 'workload',
          requestId: 'request-a',
          workload: [{ weekId: '2030-01-06', capacityMinutes: 400 }],
        },
      },
      null,
    ),
    null,
  );
  f.e.preview.set({ ...p, issues: [{ id: 'block', code: 'BLOCKED', message: 'Not eligible' }] });
  f.e.confirm();
  assert.equal(f.counts().confirms, 0);
});

test('Feature 7 normal goal create/edit/validation reports intent-specific success through the existing toast service', (t) => {
  for (const kind of ['create-goal', 'edit-goal', 'goal-action']) {
    const f = editor(t);
    f.e.request.update((r) => ({ ...r, kind }));
    f.e.compactGoalAction = () => kind === 'goal-action';
    f.e.command = () => ({
      kind,
      requestId: 'request-a',
      ...(kind === 'goal-action'
        ? { goalAction: 'complete' }
        : { goal: { title: 'Synthetic goal', scope: 'research' } }),
    });
    if (kind === 'create-goal') f.e.sourceGoal.set(null);
    f.e.review();
    f.pending.next(f.preview());
    f.confirmation.next({ plans: [], deletedPlanIds: [], selectedWeekId: '', changes: [] });
    assert.equal(f.accepted(), 1);
    assert.equal(f.counts().closes, 1);
    assert.deepEqual(f.feedback, [
      [
        kind === 'create-goal'
          ? 'Goal created successfully.'
          : kind === 'edit-goal'
            ? 'Goal updated successfully.'
            : 'Goal validated successfully.',
        'success',
      ],
    ]);
  }
});

test('Feature 7 retained draft disclosures collapse without discard prompts and remain blocked during save', (t) => {
  const savedWindow = global.window;
  let prompts = 0;
  global.window = {
    confirm: () => {
      prompts++;
      return false;
    },
  };
  t.after(() => (global.window = savedWindow));
  const { SkillActivities } = load('app/features/skills/skill-activities.ts');
  const { MeetingConnections } = load('app/features/supervisor-meetings/meeting-connections.ts');
  const { Roadmap } = load('app/features/roadmap/roadmap.ts');
  for (const [Type, name] of [
    [SkillActivities, 'guardCollapse'],
    [MeetingConnections, 'guardCollapse'],
    [Roadmap, 'guardDisclosure'],
  ]) {
    const c = Object.create(Type.prototype);
    c.saving = signal(false);
    c.busy = c.saving;
    c.dirty = () => true;
    const draft = { selection: ['retained'] };
    c.draft = () => draft;
    let prevented = false;
    const event = {
      currentTarget: { closest: () => ({ open: true }) },
      preventDefault: () => (prevented = true),
    };
    c[name](event);
    assert.equal(prevented, false);
    assert.equal(c.draft(), draft);
    c.saving.set(true);
    c[name](event);
    assert.equal(prevented, true);
    if (name === 'guardCollapse') {
      c.saving.set(false);
      assert.equal(c.canLeave(), false);
    }
  }
  assert.equal(prompts, 2, 'actual navigation/discard guards remain active');
});
