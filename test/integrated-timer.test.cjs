const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core');
const { of, throwError, Subject } = require('rxjs');
const { setImmediate } = require('node:timers');
const { performance } = require('node:perf_hooks');
const root = path.resolve(__dirname, '../src');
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
const {
  displayedSeconds,
  elapsedSinceResponse,
} = require('../src/app/core/services/focus-timer-state.ts');
const {
  canonicalWeek,
  scopeOf,
  goalFitsDate,
  goalDraft,
  weekLabel,
} = require('../src/app/features/goals/goal.models.ts');
const { GoalType } = require('../src/app/shared/models/domain.enums.ts');
const { TaskCardDetailsState } = require('../src/app/features/weekly-plan/components/plan-task.ts');
test('goal periods use calendar dates across Sunday, leap-day and year boundaries', () => {
  assert.equal(canonicalWeek('2026-11-28'), '2026-11-22');
  assert.equal(canonicalWeek('2026-11-29'), '2026-11-29');
  assert.equal(canonicalWeek('2027-01-01'), '2026-12-27');
  assert.equal(canonicalWeek('2024-02-29'), '2024-02-25');
  for (const invalid of ['2026-02-29', '2026-11-31', '2026-2-03'])
    assert.equal(canonicalWeek(invalid), '');
  const weekly = { scope: GoalType.Weekly, weekId: '2026-11-29' };
  assert.equal(goalFitsDate(weekly, '2026-12-01'), true);
  assert.equal(goalFitsDate(weekly, '2026-12-06'), false);
  assert.equal(goalFitsDate({ scope: GoalType.Monthly, month: '2026-11' }, '2026-12-01'), false);
  assert.equal(goalFitsDate({ scope: GoalType.Monthly, month: '2026-12' }, '2026-12-01'), true);
  assert.match(weekLabel('2026-12-27'), /2026.*2027/);
});
test('legacy classification never narrows goal scope and editing clones task selections', () => {
  const legacy = {
    title: 'Existing research',
    type: GoalType.Weekly,
    linkedTaskIds: ['2026-11-22:read'],
  };
  assert.equal(scopeOf(legacy), GoalType.Research);
  assert.equal(goalFitsDate(legacy, '2027-01-01'), true);
  const draft = goalDraft(legacy);
  draft.linkedTaskIds.push('2026-12-06:write');
  assert.equal(legacy.linkedTaskIds.length, 1);
  assert.equal(draft.scope, GoalType.Research);
});
test('task details expansion is independent for identical task IDs in different weeks', (t) => {
  const injector = createEnvironmentInjector([TaskCardDetailsState], Injector.NULL);
  t.after(() => injector.destroy());
  const state = injector.get(TaskCardDetailsState);
  state.set('2026-11-22:read', false);
  assert.equal(state.values().get('2026-11-22:read'), false);
  assert.equal(state.values().get('2026-11-29:read') ?? true, true);
  state.set('2026-11-29:read', true);
  assert.equal(state.values().get('2026-11-22:read'), false);
});
const { FocusTimer } = require('../src/app/core/services/focus-timer.service.ts');
const { FocusApi } = require('../src/app/core/services/focus-api.ts');
const { SyncRecovery } = require('../src/app/core/services/sync-recovery.ts');
const { Focus } = require('../src/app/features/focus/focus.ts');
const { signal } = require('@angular/core');
const stamp = '2026-11-23T12:00:00.000Z';
function completionFixture(api = {}) {
  const focus = Object.create(Focus.prototype),
    calls = [],
    feedback = [];
  focus.completionSuggestion = signal({
    taskRef: '2026-11-22:shared-task',
    title: 'Research task',
  });
  focus.completing = signal(false);
  focus.completionError = signal('');
  focus.message = signal('');
  focus.toasts = { show: (message, tone) => feedback.push({ message, tone }) };
  focus.plan = signal(null);
  focus.destroy = { onDestroy: () => () => {} };
  focus.gamification = { accept: (summary) => calls.push(['summary', summary]) };
  focus.weeklyPlans = {
    list: () =>
      of([
        { id: 'other-week', weekId: '2026-11-15' },
        { id: 'right-week', weekId: '2026-11-22' },
      ]),
    change: (id, action) => {
      calls.push([id, action]);
      return of({
        changed: true,
        xpAwarded: 10,
        gamification: { totalXp: 10 },
        plan: { weekId: '2026-11-22' },
      });
    },
    ...api,
  };
  return { focus, calls, feedback };
}
test('completion from Focus uses the linked week and task while preserving recorded minutes', () => {
  const { focus, calls, feedback } = completionFixture();
  focus.completeAppliedTask();
  assert.deepEqual(calls[0], ['right-week', { taskId: 'shared-task', action: 'complete' }]);
  assert.equal(focus.completionSuggestion(), null);
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].tone, 'success');
  assert.match(feedback[0].message, /\+10 XP/);
  assert.deepEqual(calls[1], ['summary', { totalXp: 10 }]);
});
test('a failed task completion retains the suggestion and retries completion without applying time again', () => {
  let attempts = 0;
  const { focus } = completionFixture({
    change: () => {
      attempts++;
      return throwError(() => new Error('Unavailable'));
    },
  });
  focus.completeAppliedTask();
  assert.ok(focus.completionSuggestion());
  assert.equal(focus.completing(), false);
  assert.match(focus.completionError(), /Time is already saved/);
  focus.completeAppliedTask();
  assert.equal(attempts, 2);
});
test('completion double clicks are blocked while the existing request is pending', () => {
  const pending = new Subject();
  let attempts = 0;
  const { focus, feedback } = completionFixture({
    change: () => {
      attempts++;
      return pending;
    },
  });
  focus.completeAppliedTask();
  focus.completeAppliedTask();
  assert.equal(attempts, 1);
  pending.next({ changed: false, xpAwarded: 0, gamification: {}, plan: { weekId: '2026-11-22' } });
  pending.complete();
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].tone, 'success');
  assert.match(feedback[0].message, /already completed/);
  assert.equal(focus.completing(), false);
});
test('a removed linked week cannot complete a task in another week', () => {
  const { focus, calls } = completionFixture({
    list: () => of([{ id: 'wrong', weekId: '2026-11-15' }]),
  });
  focus.completeAppliedTask();
  assert.deepEqual(calls, []);
  assert.ok(focus.completionSuggestion());
  assert.match(focus.completionError(), /no longer available/);
});
test('keeping the task open dismisses the optional offer without any mutation', () => {
  const { focus, calls } = completionFixture();
  focus.keepTaskOpen();
  assert.equal(focus.completionSuggestion(), null);
  assert.deepEqual(calls, []);
});
const row = (fields = {}) => ({
  sessionId: 'timer-one',
  mode: 'stopwatch',
  kind: 'focus',
  state: 'running',
  confirmedMilliseconds: 15000,
  elapsedMilliseconds: 18000,
  serverNow: stamp,
  leaseUntil: '2026-11-23T12:00:45.000Z',
  activityUntil: '2026-11-23T12:05:00.000Z',
  editVersion: 'version-one',
  ownerId: 'owner',
  ownerToken: 'token',
  heartbeatSequence: 1,
  focusedSeconds: 15,
  taskRef: '2026-11-22:task-one',
  taskTitle: 'Research task',
  ...fields,
});
test('three hours offline with expired legacy leases keeps the same timer running', async () => {
  let offline = false;
  const f = await fixture({
    current: () => (offline ? throwError(() => new Error('Offline')) : of(row())),
  });
  try {
    offline = true;
    await f.timer.refresh();
    f.timer.now.set(performance.now() + 10800000);
    assert.equal(f.timer.state(), 'running');
    assert.ok(f.timer.seconds() >= 10818);
    assert.equal(f.timer.snapshot().state, 'running');
    assert.match(f.timer.error(), /Running time continues/);
  } finally {
    f.destroy();
  }
});
test('a queued stop cannot target a replacement session returned by an in-flight read', async () => {
  let response = of(row());
  const f = await fixture({ current: () => response });
  try {
    const pending = new Subject();
    response = pending;
    const reading = f.timer.refresh();
    const stopping = f.timer.change('finish');
    pending.next(row({ sessionId: 'replacement', editVersion: 'replacement-version' }));
    pending.complete();
    await reading;
    await stopping;
    assert.equal(f.calls.length, 0);
    assert.equal(f.timer.snapshot().sessionId, 'replacement');
    assert.match(f.timer.error(), /changed while synchronizing/);
  } finally {
    f.destroy();
  }
});
test('running display interpolates server time without counting interval callbacks', () =>
  assert.equal(displayedSeconds(row(), 1100), 19));
test('paused display is frozen', () =>
  assert.equal(displayedSeconds(row({ state: 'paused' }), 10000), 15));
test('old heartbeat lease expiry does not truncate displayed time', () =>
  assert.equal(displayedSeconds(row(), 45000), 63));
test('interaction window expiry has no lifecycle or timing effect', () =>
  assert.equal(displayedSeconds(row({ activityUntil: stamp }), 1800000), 1818));
test('elapsed time continues beyond a countdown target', () =>
  assert.equal(displayedSeconds(row({ targetSeconds: 20 }), 20000), 38));
test('wake accounting includes sleep when the monotonic browser clock was suspended', () => {
  assert.equal(elapsedSinceResponse(50, 10800000), 10800000);
  assert.equal(elapsedSinceResponse(600000, -20000), 600000);
});
async function fixture(overrides = {}, legacyValue = null) {
  const entries = new Map(legacyValue === null ? [] : [['phd-quest.focus.v1', legacyValue]]);
  global.window = new globalThis.EventTarget();
  global.document = Object.assign(new globalThis.EventTarget(), { visibilityState: 'visible' });
  global.localStorage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
      Object.defineProperty(global.localStorage, key, {
        value,
        configurable: true,
        enumerable: true,
      });
    },
    removeItem: (key) => {
      entries.delete(key);
      delete global.localStorage[key];
    },
  };
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: { locks: { request: async (_name, _options, callback) => callback(null) } },
  });
  global.BroadcastChannel = undefined;
  let current = null;
  const calls = [];
  const api = {
    current: () => of(current),
    start: (input) => {
      calls.push(input);
      current = row(input);
      return of(current);
    },
    command: (session, action) => {
      calls.push(action);
      current = {
        ...session,
        state: action === 'stop' ? 'stopped' : action === 'pause' ? 'paused' : 'running',
      };
      return of(current);
    },
    ...overrides,
  };
  const injector = createEnvironmentInjector(
    [FocusTimer, SyncRecovery, { provide: FocusApi, useValue: api }],
    Injector.NULL,
  );
  const timer = injector.get(FocusTimer);
  await new Promise(setImmediate);
  // These lifecycle cases explicitly request a due read; rapid-return suppression is
  // covered by the synchronization regressions, rather than real one-second waits.
  timer.lastSync = 0;
  return {
    timer,
    calls,
    update: (value) => {
      current = value;
    },
    destroy: () => injector.destroy(),
  };
}
test('Weekly Plan task reference and Focus standalone entry use the same server start', async () => {
  const f = await fixture();
  try {
    await f.timer.start('stopwatch', 25, '2026-11-22:task-one');
    assert.equal(f.calls[0].taskRef, '2026-11-22:task-one');
    await f.timer.change('finish');
    await f.timer.start('countdown', 25, null);
    assert.equal(f.calls[2].taskRef, null);
  } finally {
    f.destroy();
  }
});
test('one shared session prevents replacement and stays available across refresh/navigation', async () => {
  const f = await fixture();
  try {
    await f.timer.start('stopwatch', 25, null);
    await f.timer.refresh();
    await f.timer.start('stopwatch', 25, '2026-11-22:another');
    assert.equal(f.calls.length, 1);
    assert.match(f.timer.error(), /already exists/);
    assert.ok(f.timer.snapshot());
  } finally {
    f.destroy();
  }
});
test('pause/resume keep one session and stop hides the global timer while preserving history confirmation', async () => {
  const f = await fixture();
  try {
    await f.timer.start('stopwatch', 25, null);
    await f.timer.change('pause');
    assert.equal(f.timer.snapshot().state, 'paused');
    await f.timer.change('resume');
    assert.equal(f.timer.snapshot().state, 'running');
    await f.timer.change('finish');
    assert.equal(f.timer.snapshot(), null);
    assert.equal(f.timer.lastSaved().state, 'stopped');
  } finally {
    f.destroy();
  }
});
test('a change from another tab is reconciled from the server rather than local elapsed state', async () => {
  const f = await fixture();
  try {
    f.update(row({ state: 'paused', recovered: true }));
    await f.timer.refresh();
    assert.equal(f.timer.snapshot().recovered, true);
    assert.equal(f.timer.seconds(), 15);
    f.update(null);
    f.timer.lastSync = 0;
    await f.timer.refresh();
    assert.equal(f.timer.snapshot(), null);
  } finally {
    f.destroy();
  }
});
test('command conflicts retain the current session and expose recovery feedback', async () => {
  const f = await fixture({ command: () => throwError(() => new Error('Stale timer version')) });
  try {
    await f.timer.start('stopwatch', 25, null);
    await f.timer.change('pause');
    assert.match(f.timer.error(), /Stale timer version/);
    assert.equal(f.timer.snapshot().state, 'running');
  } finally {
    f.destroy();
  }
});
test('a user command waits for an in-flight current read instead of dropping the action', async () => {
  const pending = new Subject();
  const f = await fixture({ current: () => pending });
  try {
    const work = f.timer.start('stopwatch', 25, null);
    assert.equal(f.timer.busy(), true);
    assert.equal(f.calls.length, 0);
    pending.next(null);
    pending.complete();
    await work;
    assert.equal(f.calls.length, 1);
    assert.equal(f.timer.snapshot().state, 'running');
  } finally {
    f.destroy();
  }
});
test('hiding, blurring, closing and destroying tabs never emit a timer mutation', async () => {
  const f = await fixture();
  try {
    f.update(row());
    await f.timer.refresh();
    global.document.visibilityState = 'hidden';
    global.document.dispatchEvent(new globalThis.Event('visibilitychange'));
    for (const name of ['blur', 'pagehide', 'beforeunload'])
      global.window.dispatchEvent(new globalThis.Event(name));
    assert.equal(f.timer.state(), 'running');
    assert.deepEqual(f.calls, []);
  } finally {
    f.destroy();
  }
  assert.deepEqual(f.calls, []);
});

test('Feature 7 legacy clearing preserves synchronization errors and server timer state', async () => {
  const f = await fixture({}, 'invalid-json');
  try {
    assert.match(f.timer.legacyError(), /legacy local timer is invalid/);
    f.timer.snapshot.set(row());
    f.timer.error.set('Synchronization unavailable');
    const before = f.timer.snapshot();
    f.timer.clearInvalid();
    assert.equal(f.timer.legacyError(), '');
    assert.equal(f.timer.error(), 'Synchronization unavailable');
    assert.equal(f.timer.snapshot(), before);
    assert.equal(global.localStorage.getItem('phd-quest.focus.v1'), null);
    assert.equal(f.calls.length, 0);
    f.timer.lastSync = 0;
    await f.timer.refresh();
    assert.equal(f.calls.length, 0, 'retry reads current state without replaying a command');
  } finally {
    f.destroy();
  }
});
