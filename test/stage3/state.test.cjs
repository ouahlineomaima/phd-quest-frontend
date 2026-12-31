const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core');
const { of, Subject, throwError } = require('rxjs');
const { HttpErrorResponse } = require('@angular/common/http');
const root = path.resolve(__dirname, '../../src');
function load(relative) {
  return require(path.join(root, relative));
}
const original = Module._extensions['.ts'];
Module._extensions['.ts'] = (mod, file) => {
  if (!file.startsWith(root)) return original(mod, file);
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
};
const { partitionMeetings, nextMeetingDelay, watchMeetingTime } = load(
  'app/features/supervisor-meetings/meeting-time-state.ts',
);
const { ReferenceOptions } = load('app/shared/state/reference-options.ts');
const { EditorFeedback } = load('app/shared/state/editor-feedback.ts');
const { ResearchApi } = load('app/core/services/research-api.ts');
const { SkillsFacade } = load('app/features/skills/skills-facade.ts');
const { MeetingsFacade } = load('app/features/supervisor-meetings/meetings-facade.ts');
const { calendarDate, nextDateBoundary } = load('app/core/services/gamification-calendar.ts');
const { GamificationState, streakStatus } = load('app/core/services/gamification.service.ts');
const { signal } = require('@angular/core');
const { skillTabForKey } = load('app/features/skills/skill-detail-tabs.ts');
const { SkillEditors } = load('app/features/skills/skill-editors.ts');
const { SkillActivities } = load('app/features/skills/skill-activities.ts');
const { ToastService } = load('app/core/services/toast.service.ts');
const { suggestedXp, objectiveCommand, rebaseTaskDraft, planningLabels } = load(
  'app/features/weekly-plan/models/planning.models.ts',
);
const { TaskFields } = load('app/features/weekly-plan/components/task-fields.ts');
const { PlanningEditor } = load('app/features/weekly-plan/components/planning-editor.ts');
const { goalDraft, goalFitsDate } = load('app/features/goals/goal.models.ts');
const { Switch } = load('app/shared/components/switch.ts');
const { fieldMessage } = load('app/shared/components/form-validation.ts');
const { Roadmap, chapterReady, sameGoalIds } = load('app/features/roadmap/roadmap.ts');

test('roadmap readiness depends on manual required validation, independently of derived progress', () => {
  const required = {
    id: 'required',
    mandatory: true,
    completed: false,
    progress: { percentage: 100 },
  };
  const optional = { id: 'optional', mandatory: false, completed: false };
  assert.equal(chapterReady({ checkpoints: [required, optional] }), false);
  assert.equal(chapterReady({ checkpoints: [{ ...required, completed: true }, optional] }), true);
});

test('roadmap goal-link dirty comparison ignores order and preserves reference arrays', () => {
  const left = ['goal-b', 'goal-a'],
    right = ['goal-a', 'goal-b'];
  assert.equal(sameGoalIds(left, right), true);
  assert.deepEqual(left, ['goal-b', 'goal-a']);
  assert.equal(sameGoalIds(left, ['goal-a']), false);
  assert.equal(sameGoalIds(undefined, []), true);
});

function roadmapConfirmationFixture(t) {
  const previous = new Map(
    ['document', 'HTMLElement', 'requestAnimationFrame'].map((key) => [key, globalThis[key]]),
  );
  globalThis.document = { activeElement: null };
  globalThis.HTMLElement = class {};
  globalThis.requestAnimationFrame = (callback) => callback();
  t.after(() => {
    for (const [key, value] of previous)
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
  });
  const editor = Object.create(Roadmap.prototype),
    calls = [];
  Object.assign(editor, {
    busy: signal(false),
    loading: () => false,
    alive: () => false,
    completion: signal(null),
    completionError: signal(''),
    completionBlocked: signal(false),
    structure: signal({ modelVersion: 2, revision: 4 }),
    draftRevision: 4,
    detail: signal(null),
    editingCheckpoints: () => false,
    completionDialog: () => ({ nativeElement: { close() {} } }),
    layoutDrawer() {},
    destroy: { onDestroy: () => () => {} },
    api: {
      change: (...args) => {
        calls.push(args);
        return new Subject();
      },
    },
    evidence: () => ({}),
    draftDirty: () => false,
  });
  return { editor, calls };
}

test('roadmap completion requires current chapter, required validation, confirmation and saved drafts', (t) => {
  const { editor, calls } = roadmapConfirmationFixture(t);
  const current = {
    id: 'stable-level',
    levelNumber: 0,
    status: 'current',
    checkpoints: [{ mandatory: true, completed: false }],
  };
  editor.complete(current);
  assert.equal(calls.length, 0);
  const ready = { ...current, checkpoints: [{ mandatory: true, completed: true }] };
  editor.complete({ ...ready, status: 'locked' });
  assert.equal(calls.length, 0);
  editor.busy.set(true);
  editor.complete(ready);
  assert.equal(editor.completion(), null);
  editor.busy.set(false);
  editor.draftDirty = () => true;
  editor.complete(ready);
  assert.equal(calls.length, 0);
  editor.draftDirty = () => false;
  editor.detail.set(ready);
  editor.complete(ready);
  assert.equal(calls.length, 0, 'opening confirmation performs no mutation');
  editor.cancelCompletion();
  assert.equal(editor.completion(), null);
  assert.equal(calls.length, 0, 'cancelling confirmation performs no mutation');
  editor.complete(ready);
  editor.confirmCompletion();
  editor.confirmCompletion();
  assert.deepEqual(calls, [
    [
      'POST',
      'roadmap/commands',
      {
        revision: 4,
        command: { type: 'complete-level', levelId: 'stable-level', confirm: true },
      },
    ],
  ]);
  editor.busy.set(false);
  editor.completion.set(null);
  editor.complete(ready);
  editor.structure.set({ modelVersion: 2, revision: 5 });
  editor.confirmCompletion();
  assert.equal(calls.length, 1, 'stale confirmation never sends a second mutation');
  assert.equal(editor.completionBlocked(), true);
});

test('roadmap evidence saves preserve validation and checkpoint link edits omit unrelated fields', (t) => {
  const { editor, calls: mutations } = roadmapConfirmationFixture(t),
    calls = [];
  Object.assign(editor, {
    evidence: () => ({ checkpoint: 'Draft evidence' }),
    editingCheckpoints: () => false,
    save: (...args) => calls.push(args),
    goalsLoaded: () => true,
    goalLoading: () => false,
    goalError: () => '',
    goalIds: () => ({ checkpoint: ['existing-goal'] }),
  });
  const level = { id: 'stable-level', levelNumber: 3, status: 'current' },
    checkpoint = {
      id: 'checkpoint',
      checkpointIdentity: 'immutable-uuid',
      title: 'Evidence checkpoint',
      mandatory: true,
      completed: true,
      evidence: 'Saved evidence',
    };
  editor.saveEvidence(level, checkpoint);
  assert.deepEqual(calls[0][0], {
    type: 'save-evidence',
    levelId: 'stable-level',
    checkpointIdentity: 'immutable-uuid',
    evidence: 'Draft evidence',
  });
  assert.equal(checkpoint.completed, true, 'editing evidence preserves validation');
  editor.saveGoalLinks(level, checkpoint);
  assert.deepEqual(calls[1][0], {
    type: 'link-goals',
    levelId: 'stable-level',
    checkpointIdentity: 'immutable-uuid',
    goalIds: ['existing-goal'],
  });
  editor.detail.set({ ...level, status: 'completed', checkpoints: [checkpoint] });
  editor.checkpoint(editor.detail(), checkpoint);
  assert.equal(mutations.length, 0, 'opening historical invalidation does not submit');
  assert.equal(editor.completion().completed, false);
  assert.equal(editor.completion().consequence, 'This completed level will need revalidation.');
  editor.confirmCompletion();
  editor.confirmCompletion();
  assert.deepEqual(mutations, [
    [
      'POST',
      'roadmap/commands',
      {
        revision: 4,
        command: {
          type: 'validate-checkpoint',
          levelId: 'stable-level',
          checkpointIdentity: 'immutable-uuid',
          completed: false,
          evidence: 'Draft evidence',
        },
      },
    ],
  ]);
  editor.busy.set(false);
  editor.completion.set(null);
  editor.saveGoalLinks({ ...level, status: 'completed' }, checkpoint);
  assert.deepEqual(calls[2][0], calls[1][0], 'historical link edits still omit unrelated fields');
  editor.checkpoint({ ...level, status: 'locked' }, checkpoint);
  assert.equal(editor.completion(), null, 'future levels cannot validate checkpoints');
  editor.saveGoalLinks({ ...level, status: 'locked' }, checkpoint);
  assert.equal(calls.length, 4, 'future-level planning supports goal links');
  editor.editingCheckpoints = () => true;
  editor.checkpoint(level, checkpoint);
  assert.equal(editor.completion(), null, 'validation cannot race an unsaved structural draft');
});
test('intent action labels retain explicit subsequent confirmation for every planning command', () => {
  for (const [request, intent, confirm] of [
    [{ kind: 'create-goal' }, 'Create goal', 'Confirm goal creation'],
    [{ kind: 'create-task' }, 'Create task', 'Confirm task creation'],
    [{ kind: 'edit-goal' }, 'Save changes', 'Confirm changes'],
    [{ kind: 'edit-goal', linksOnly: true }, 'Save links', 'Confirm links'],
    [{ kind: 'edit-task', taskLinksOnly: true }, 'Save links', 'Confirm links'],
    [{ kind: 'goal-action', goalAction: 'complete' }, 'Validate goal', 'Confirm validation'],
    [{ kind: 'goal-action', goalAction: 'archive' }, 'Archive goal', 'Confirm archive'],
    [{ kind: 'edit-task' }, 'Save changes', 'Confirm changes'],
    [{ kind: 'move-task' }, 'Reschedule task', 'Confirm reschedule'],
  ])
    assert.deepEqual(planningLabels(request), { intent, confirm });
});

test('field validation uses English messages for required, range and acknowledgement failures', () => {
  assert.equal(fieldMessage({ valueMissing: true }, 'Goal title'), 'Goal title is required.');
  assert.equal(
    fieldMessage({ valueMissing: true }, 'Confirmation'),
    'Confirm this option to continue.',
  );
  assert.equal(
    fieldMessage({ rangeOverflow: true }, 'XP reward'),
    'XP reward is outside the allowed range.',
  );
});
test('task relationship-only commands omit protected metadata and retain plan identity/version', () => {
  const editor = Object.create(PlanningEditor.prototype);
  Object.assign(editor, {
    request: () => ({ kind: 'edit-task', requestId: 'request', task: { id: 'protected-task' } }),
    source: () => ({ id: 'saved-plan', editVersion: 'version' }),
    date: () => '',
    adjustments: () => [],
    goalResolutions: () => [],
    isPlan: () => false,
    isTask: () => true,
    isGoal: () => false,
    isGoalAction: () => false,
    isDeletion: () => false,
    taskLinksOnly: () => true,
    task: () => ({
      goalIds: ['saved-goal'],
      title: 'Protected title',
      xpReward: 10,
      actualMinutes: 45,
    }),
  });
  const command = editor.command();
  assert.deepEqual(command.task, { goalIds: ['saved-goal'] });
  assert.equal(command.taskId, 'protected-task');
  assert.equal(command.planId, 'saved-plan');
  assert.equal(command.editVersion, 'version');
});
test('shared switch emits explicit boolean changes and respects disabled state', () => {
  const control = Object.create(Switch.prototype),
    values = [];
  Object.assign(control, {
    checked: () => false,
    disabled: () => false,
    changed: { emit: (value) => values.push(value) },
  });
  control.toggle();
  assert.deepEqual(values, [true]);
  control.checked = () => true;
  control.toggle();
  assert.deepEqual(values, [true, false]);
  control.disabled = () => true;
  control.toggle();
  assert.deepEqual(values, [true, false]);
});

test('goal previews preserve the chosen period when the shell calendar has not loaded', () => {
  const editor = Object.create(PlanningEditor.prototype);
  const date = signal('');
  const draft = { title: 'Research outcome', scope: 'weekly', weekId: '2026-11-22' };
  Object.assign(editor, {
    request: () => ({ kind: 'create-goal', requestId: 'synthetic-request' }),
    source: () => null,
    date,
    adjustments: () => [],
    goalResolutions: () => [],
    checkpointLinkDraft: () => undefined,
    isPlan: () => false,
    isTask: () => false,
    isGoal: () => true,
    isGoalAction: () => false,
    linksOnly: () => false,
    isDeletion: () => false,
    goal: () => draft,
    sourceGoal: () => null,
  });
  const command = editor.command();
  assert.equal(Object.hasOwn(command, 'date'), false);
  assert.deepEqual(command.goal, draft);
  date.set('2026-11-30');
  assert.equal(editor.command().date, '2026-11-30');
  assert.equal(editor.command().goal.weekId, '2026-11-22');
});

test('link-only planning preserves saved goal metadata, identity/version and manual validation', () => {
  const source = {
    id: 'saved-goal',
    title: 'Saved title',
    description: 'Context',
    deliverable: 'Brief',
    scope: 'research',
    weekId: null,
    month: null,
    targetDate: '2027-04-12',
    relatedWeekId: '2026-11-29',
    relatedRoadmapLevel: 2,
    editVersion: 'saved-version',
    completedAt: '2026-12-01T12:00:00Z',
    linkedTaskIds: ['2026-11-29:original'],
  };
  const editor = Object.create(PlanningEditor.prototype);
  Object.assign(editor, {
    request: () => ({ kind: 'edit-goal', requestId: 'request', linksOnly: true }),
    source: () => null,
    date: () => '',
    adjustments: () => [],
    goalResolutions: () => [],
    checkpointLinkDraft: () => undefined,
    isPlan: () => false,
    isTask: () => false,
    isGoal: () => true,
    isGoalAction: () => false,
    isDeletion: () => false,
    linksOnly: () => true,
    sourceGoal: () => source,
    goal: () => ({
      ...goalDraft(source),
      title: 'Unrelated draft metadata',
      linkedTaskIds: ['2026-11-29:original', '2026-12-06:other'],
    }),
  });
  const command = editor.command();
  assert.deepEqual(command.goal, {
    title: source.title,
    linkedTaskIds: ['2026-11-29:original', '2026-12-06:other'],
  });
  assert.equal(command.goalId, source.id);
  assert.equal(command.goalVersion, source.editVersion);
  assert.equal(command.goalAction, undefined);
  assert.equal(source.completedAt, '2026-12-01T12:00:00Z');
  editor.linksOnly = () => false;
  editor.goal = () => ({ ...goalDraft(source), title: 'Edited metadata' });
  assert.deepEqual(editor.command().goal.linkedTaskIds, source.linkedTaskIds);
});

test('goal activity eligibility respects weekly/monthly boundaries and research scope', () => {
  assert.equal(goalFitsDate({ scope: 'weekly', weekId: '2026-11-29' }, '2026-12-05'), true);
  assert.equal(goalFitsDate({ scope: 'weekly', weekId: '2026-11-29' }, '2026-12-06'), false);
  assert.equal(goalFitsDate({ scope: 'monthly', month: '2026-12' }, '2026-11-30'), false);
  assert.equal(goalFitsDate({ scope: 'monthly', month: '2026-12' }, '2026-12-01'), true);
  assert.equal(goalFitsDate({ scope: 'research' }, '2027-01-01'), true);
});

test('planning XP suggestions follow every duration boundary', () => {
  for (const [minutes, xp] of [
    [1, 2],
    [15, 2],
    [16, 5],
    [30, 5],
    [31, 8],
    [45, 8],
    [46, 10],
    [60, 10],
    [61, 15],
    [90, 15],
    [91, 20],
    [120, 20],
    [121, 25],
    [150, 25],
    [151, 30],
    [1440, 240],
    [0, 0],
    [1441, 0],
    [1.5, 0],
  ])
    assert.equal(suggestedXp(minutes), xp);
});

test('task rewards follow suggestions until customized and resume only on explicit request', () => {
  const fields = Object.create(TaskFields.prototype);
  let draft = { title: 'Read', estimatedMinutes: 30, xpReward: 5 };
  Object.assign(fields, {
    draft: () => draft,
    follow: signal(true),
    protectedXp: () => false,
    suggestion: () => suggestedXp(draft.estimatedMinutes),
    changed: {
      emit: (value) => {
        draft = value;
      },
    },
  });
  fields.estimate(45);
  assert.equal(draft.xpReward, 8);
  fields.reward({ target: { value: '17' } });
  fields.estimate(90);
  assert.equal(draft.xpReward, 17);
  fields.useSuggestion();
  assert.equal(draft.xpReward, 15);
  fields.estimate(120);
  assert.equal(draft.xpReward, 20);
});

test('objective commands omit inactive goal proposals without discarding their local draft', () => {
  const draft = {
    title: 'Read papers',
    goalMode: 'independent',
    newGoal: { title: '', type: 'weekly' },
    goalTaskIds: ['task'],
  };
  const command = objectiveCommand(draft);
  assert.equal(command.newGoal, undefined);
  assert.equal(command.goalTaskIds, undefined);
  assert.equal(draft.newGoal.title, '');
});

test('planning rebase preserves user edits and adopts authoritative protected task values', () => {
  const original = {
    title: 'Read',
    description: '',
    date: '2027-01-01',
    estimatedMinutes: 30,
    xpReward: 5,
    status: 'pending',
  };
  const latest = {
    ...original,
    description: 'Saved elsewhere',
    status: 'completed',
    estimatedMinutes: 45,
    xpReward: 8,
    firstCompletedAt: '2027-01-01T12:00:00Z',
  };
  const draft = { ...original, title: 'My unsaved title', estimatedMinutes: 60, xpReward: 19 };
  const result = rebaseTaskDraft(original, latest, draft);
  assert.equal(result.title, 'My unsaved title');
  assert.equal(result.description, 'Saved elsewhere');
  assert.equal(result.estimatedMinutes, 45);
  assert.equal(result.xpReward, 8);
});

test('the central toast queue deduplicates messages, caps visible items and keeps errors until dismissal', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const f = fixture(ToastService);
  try {
    const first = f.state.show('Saved', 'success');
    assert.equal(f.state.show('Saved', 'success'), first);
    assert.equal(f.state.items().length, 1);
    assert.equal(f.state.show('   '), null);
    const error = f.state.show('Keep my draft', 'error');
    t.mock.timers.tick(6001);
    assert.deepEqual(
      f.state.items().map((item) => item.id),
      [error],
    );
    t.mock.timers.tick(60000);
    assert.equal(f.state.items()[0].message, 'Keep my draft');
    for (let i = 0; i < 5; i++) f.state.show('Message ' + i);
    assert.equal(f.state.items().length, 4);
    assert.equal(f.state.items()[0].message, 'Message 1');
    f.state.dismiss(f.state.items()[0].id);
    assert.equal(f.state.items().length, 3);
  } finally {
    f.destroy();
  }
});

test('toast expiry pauses independently for hover and keyboard focus and resumes with remaining time', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const f = fixture(ToastService);
  try {
    const id = f.state.show('Saved', 'success');
    t.mock.timers.tick(2000);
    f.state.pause(id, 'pointer');
    f.state.pause(id, 'focus');
    t.mock.timers.tick(30000);
    f.state.resume(id, 'pointer');
    t.mock.timers.tick(30000);
    assert.equal(f.state.items().length, 1);
    f.state.resume(id, 'focus');
    t.mock.timers.tick(3999);
    assert.equal(f.state.items().length, 1);
    t.mock.timers.tick(1);
    assert.equal(f.state.items().length, 0);
  } finally {
    f.destroy();
  }
});

test('skill detail tabs wrap with arrow keys and expose Home/End without claiming other shortcuts', () => {
  assert.equal(skillTabForKey('overview', 'ArrowLeft'), 'history');
  assert.equal(skillTabForKey('history', 'ArrowRight'), 'overview');
  assert.equal(skillTabForKey('evidence', 'Home'), 'overview');
  assert.equal(skillTabForKey('activities', 'End'), 'history');
  assert.equal(skillTabForKey('activities', 'Escape'), null);
});

test('skill editor cancellation preserves a changed draft until explicit discard and blocks leaving during save', () => {
  const editor = Object.create(SkillEditors.prototype);
  const dialog = { open: true, getAttribute: () => 'skill-editor-title' };
  editor.activeDialog = dialog;
  editor.skillForm = { name: 'Original', description: '' };
  editor.order = ['opened-skill'];
  editor.initialDraft = JSON.stringify({ form: editor.skillForm, order: editor.order });
  editor.busy = signal(false);
  editor.conflictDraft = signal('');
  editor.pickerOpen = signal(true);
  editor.partialOrder = signal(false);
  let closed = 0;
  editor.closeDialog = () => closed++;
  editor.feedback = { reset: () => {} };
  const originalWindow = globalThis.window;
  try {
    globalThis.window = { confirm: () => false };
    assert.equal(editor.hasUnsavedChanges(), false);
    editor.skillForm.description = 'My unsaved research note';
    assert.equal(editor.requestClose(dialog), false);
    assert.equal(editor.skillForm.description, 'My unsaved research note');
    assert.equal(closed, 0);
    editor.skillForm.description = '';
    editor.conflictDraft.set('{"associations":[]}');
    assert.equal(editor.canLeave(), false);
    editor.conflictDraft.set('');
    globalThis.window.confirm = () => true;
    editor.busy.set(true);
    assert.equal(editor.canLeave(), false);
    editor.busy.set(false);
    assert.equal(editor.requestClose(dialog), true);
    assert.equal(closed, 1);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test('proficiency and activity saves retain captured skill identity/version and reject stale drafts', () => {
  const editor = Object.create(SkillEditors.prototype),
    calls = [];
  editor.actionSkill = { id: 'opened-skill', editVersion: 'captured-version' };
  editor.current = () => ({ id: 'later-selection' });
  editor.confirmed = true;
  editor.proficiency = 2;
  editor.justification = 'Reviewed';
  editor.mutate = (...args) => calls.push(args);
  editor.saveProficiency({ preventDefault() {} }, {});
  assert.equal(calls[0][1], 'opened-skill/proficiency');
  const associations = [
    {
      sourceType: 'roadmap_checkpoint',
      sourceId: '1:same-id',
      targetLevel: null,
      checkpointIdentity: 'immutable-uuid',
      levelId: 'stable-level',
    },
  ];
  const activities = Object.create(SkillActivities.prototype),
    inspected = [];
  let stale = true;
  Object.assign(activities, {
    skillId: editor.actionSkill.id,
    version: signal(editor.actionSkill.editVersion),
    rows: signal(associations),
    baseline: signal(''),
    saving: signal(false),
    error: signal(''),
    dirty: () => true,
    stale: () => stale,
    destroy: { onDestroy: () => () => {} },
    toasts: { show: () => {} },
    state: {
      change: (...args) => {
        calls.push(args);
        return of({});
      },
      inspect: (id) => {
        inspected.push(id);
        return of({ id, editVersion: 'saved-version', associations });
      },
      tree: signal({ skills: [{ id: 'opened-skill' }] }),
    },
  });
  activities.save();
  assert.equal(calls.length, 1, 'stale activity drafts must not dispatch');
  stale = false;
  activities.save();
  assert.equal(calls[1][1], 'opened-skill');
  assert.equal(calls[1][2].associations[0].checkpointIdentity, 'immutable-uuid');
  assert.equal(calls[1][2].associations[0].levelId, 'stable-level');
  assert.equal(calls[1][3], 'captured-version');
  assert.deepEqual(inspected, ['opened-skill']);
  assert.equal(activities.saving(), false);
});

test('gamification refresh boundary follows local midnight through short and long DST dates', () => {
  for (const [at, zone, expected] of [
    ['2026-11-26T23:59:59Z', 'UTC', '2026-11-27T00:00:00Z'],
    ['2026-03-08T05:00:00Z', 'America/New_York', '2026-03-09T04:00:00Z'],
    ['2026-11-01T04:00:00Z', 'America/New_York', '2026-11-02T05:00:00Z'],
    ['2026-12-31T23:59:59Z', 'UTC', '2027-01-01T00:00:00Z'],
  ]) {
    assert.equal(nextDateBoundary(Date.parse(at), zone), Date.parse(expected));
    assert.notEqual(
      calendarDate(Date.parse(expected), zone),
      calendarDate(Date.parse(expected) - 1, zone),
    );
  }
  const at = Date.parse('2026-11-26T22:59:59Z');
  const boundary = nextDateBoundary(at, 'Africa/Casablanca');
  assert.equal(
    calendarDate(boundary - 1, 'Africa/Casablanca'),
    calendarDate(at, 'Africa/Casablanca'),
  );
  assert.notEqual(
    calendarDate(boundary, 'Africa/Casablanca'),
    calendarDate(at, 'Africa/Casablanca'),
  );
});
test('gamification keeps unknown and last-confirmed values distinct and accepts mutations over pending reads', () => {
  const state = Object.create(GamificationState.prototype),
    pending = new Subject();
  state.summary = signal(null);
  state.loading = signal(false);
  state.error = signal(false);
  state.destroyRef = { onDestroy: () => () => {} };
  state.http = { get: () => pending };
  state.recovery = { read: (_key, _scopes, load) => load() };
  state.refresh();
  assert.equal(state.loading(), true);
  assert.equal(state.summary(), null);
  const confirmed = {
    totalXp: 0,
    playerLevel: 1,
    currentStreak: 0,
    todayActivity: { taskCompletionCount: 0 },
  };
  state.accept(confirmed);
  pending.next({ totalXp: 999 });
  assert.equal(state.summary(), confirmed);
  assert.equal(state.loading(), false);
  assert.equal(streakStatus(confirmed), 'Start a streak');
  state.http = { get: () => throwError(() => new Error('offline')) };
  state.refresh();
  assert.equal(state.error(), true);
  assert.equal(state.summary(), confirmed);
});
const failure = () => throwError(() => new HttpErrorResponse({ status: 503 }));
function fixture(type, api = {}) {
  const injector = createEnvironmentInjector(
    [type, { provide: ResearchApi, useValue: api }],
    Injector.NULL,
  );
  return { state: injector.get(type), destroy: () => injector.destroy() };
}
const meeting = (id, at, status = 'scheduled') => ({ id, scheduledAt: at, status });
test('absolute meeting boundary retains equality then moves to reverse-ordered history', () => {
  const at = Date.parse('2026-11-18T23:59:00Z'),
    rows = [
      meeting('past', '2026-11-18T22:00:00Z'),
      meeting('soon', new Date(at).toISOString()),
      meeting('done', '2026-11-19T01:00:00Z', 'completed'),
    ];
  assert.deepEqual(
    partitionMeetings(rows, at).upcoming.map((m) => m.id),
    ['soon'],
  );
  assert.deepEqual(
    partitionMeetings(rows, at + 1).history.map((m) => m.id),
    ['done', 'soon', 'past'],
  );
  assert.equal(nextMeetingDelay(rows, at), 1);
  assert.equal(rows[0].id, 'past');
});
test('offset instants remain ordered through midnight and DST fallback without local conversion', () => {
  const rows = [
    meeting('first', '2026-11-01T01:30:00-04:00'),
    meeting('second', '2026-11-01T01:30:00-05:00'),
  ];
  assert.deepEqual(
    partitionMeetings(rows, Date.parse('2026-11-01T06:00:00Z')).upcoming.map((m) => m.id),
    ['second'],
  );
  assert.equal(
    nextMeetingDelay(
      [meeting('midnight', '2026-11-19T00:00:00+01:00')],
      Date.parse('2026-11-18T22:59:59Z'),
    ),
    1001,
  );
});
test('boundary scheduler uses bounded timers and cancels all work on destruction', () => {
  let now = 1000,
    callback,
    delay,
    active = false,
    clears = 0;
  const seen = [];
  const stop = watchMeetingTime(
    () => [meeting('a', new Date(1500).toISOString())],
    (at) => seen.push(at),
    {
      now: () => now,
      set: (work, ms) => {
        callback = work;
        delay = ms;
        active = true;
        return 9;
      },
      clear: (handle) => {
        assert.equal(handle, 9);
        clears++;
        active = false;
      },
    },
  );
  assert.equal(delay, 501);
  now = 1501;
  callback();
  assert.deepEqual(seen, [1000, 1501]);
  assert.equal(delay, 60000);
  stop();
  callback();
  assert.equal(active, false);
  assert.equal(clears, 1);
  assert.equal(seen.length, 2);
});
test('optional references cancel superseded reads, retain options on failure and retry independently', () => {
  const pending = new Subject(),
    callbacks = new Set();
  let calls = 0;
  const resource = new ReferenceOptions(
    () => (++calls === 1 ? of([{ id: 'kept' }]) : calls === 2 ? failure() : pending),
    {
      onDestroy: (work) => {
        callbacks.add(work);
        return () => callbacks.delete(work);
      },
    },
  );
  resource.load();
  assert.equal(resource.ready(), true);
  resource.load();
  assert.equal(resource.ready(), false);
  assert.deepEqual(resource.data(), [{ id: 'kept' }]);
  assert.ok(resource.error());
  resource.load();
  assert.equal(pending.observed, true);
  for (const stop of callbacks) stop();
  assert.equal(pending.observed, false);
});
test('Skill primary loading never requires optional resources and forwards captured versions unchanged', () => {
  let writes;
  const f = fixture(SkillsFacade, {
    skills: () => of({ categories: [], skills: [{ id: 'skill' }] }),
    change: (...args) => {
      writes = args;
      return of({});
    },
  });
  try {
    f.state.load();
    assert.equal(f.state.loaded(), true);
    assert.equal(f.state.tree().skills[0].id, 'skill');
    f.state.change('PATCH', 'skill', { name: 'draft' }, 'old-token').subscribe();
    assert.equal(writes[3], 'old-token');
  } finally {
    f.destroy();
  }
});
test('Meeting primary records survive summary/profile failures and recover without goal/roadmap reads', () => {
  const f = fixture(MeetingsFacade, {
    meetings: () => of({ timezone: 'Africa/Casablanca', items: [{ id: 'meeting' }] }),
    get: failure,
    supervisors: failure,
  });
  try {
    f.state.load(null, { archived: 'active', status: '', supervisorId: '' });
    f.state.profiles.load();
    assert.equal(f.state.loaded(), true);
    assert.equal(f.state.error(), '');
    assert.equal(f.state.meetings()[0].id, 'meeting');
    assert.ok(f.state.summaryError());
    assert.ok(f.state.profiles.error());
  } finally {
    f.destroy();
  }
});
test('conflict feedback preserves the draft, never retries a stale command, and discards only explicitly', () => {
  const f = fixture(EditorFeedback);
  let attempts = 0,
    discarded = 0;
  const draft = { notes: 'unsaved note' };
  try {
    f.state.save(
      () => {
        attempts++;
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { code: 'STALE_RECORD', message: 'Changed' },
            }),
        );
      },
      draft,
      () => assert.fail('stale succeeded'),
      () => of({ notes: 'new server note' }),
      () => discarded++,
    );
    assert.equal(attempts, 1);
    assert.deepEqual(JSON.parse(f.state.conflictDraft()), draft);
    f.state.inspectLatest();
    assert.equal(JSON.parse(f.state.latestRecord()).notes, 'new server note');
    assert.equal(attempts, 1);
    assert.deepEqual(JSON.parse(f.state.conflictDraft()), draft);
    assert.equal(discarded, 0);
    f.state.discardDraft();
    assert.equal(discarded, 1);
    assert.equal(f.state.conflictDraft(), '');
  } finally {
    f.destroy();
  }
});
test('destroying feature state cancels its active request', () => {
  const pending = new Subject(),
    f = fixture(SkillsFacade, { skills: () => pending });
  f.state.load();
  assert.equal(pending.observed, true);
  f.destroy();
  assert.equal(pending.observed, false);
});
