const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
const { setImmediate } = require('node:timers');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core'),
  { of, throwError } = require('rxjs'),
  { HttpErrorResponse } = require('@angular/common/http');
const root = path.resolve(__dirname, '../../src'),
  previous = Module._extensions['.ts'];
Module._extensions['.ts'] = (mod, file) => {
  if (!file.startsWith(root)) return previous(mod, file);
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
const { FocusTimer } = require('../../src/app/core/services/focus-timer.service.ts'),
  { FocusApi } = require('../../src/app/core/services/focus-api.ts'),
  { ToastService } = require('../../src/app/core/services/toast.service.ts');
const stamp = '2026-12-06T12:00:00.000Z';
const row = () => ({
  sessionId: 'parent',
  mode: 'countdown',
  targetSeconds: 150000,
  kind: 'focus',
  state: 'paused',
  timerPolicy: 'manual',
  taskRef: '2026-12-06:read',
  taskTitle: 'Literature review',
  confirmedMilliseconds: 1333,
  elapsedMilliseconds: 1333,
  focusedSeconds: 1,
  serverNow: stamp,
  editVersion: 'version-1',
  recovered: false,
});
const br = (state = 'running') => ({
  breakId: 'break-one',
  policy: 'target',
  state,
  targetSeconds: 300,
  startedAt: stamp,
  endedAt: state === 'stopped' ? stamp : null,
  confirmedMilliseconds: 0,
  elapsedMilliseconds: 0,
  intervalStartedAt: state === 'running' ? stamp : null,
  lastChangedAt: stamp,
  needsFinalization: false,
});
async function fixture(initial, overrides = {}) {
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    BroadcastChannel: globalThis.BroadcastChannel,
  };
  globalThis.window = new globalThis.EventTarget();
  globalThis.document = Object.assign(new globalThis.EventTarget(), { visibilityState: 'visible' });
  globalThis.localStorage = { getItem: () => null, removeItem: () => {} };
  globalThis.BroadcastChannel = undefined;
  let current = structuredClone(initial);
  const calls = [],
    notices = [];
  const api = {
    current: () => of(structuredClone(current)),
    startBreak: (parent, id) => {
      calls.push('start');
      current = {
        ...current,
        state: 'paused',
        break: { ...br(), breakId: id },
        editVersion: 'version-2',
      };
      return of(structuredClone(current));
    },
    breakCommand: (parent, id, action) => {
      calls.push(action);
      current = {
        ...current,
        editVersion: 'version-3',
        break: {
          ...current.break,
          state:
            action === 'end' || action === 'reconcile'
              ? 'stopped'
              : action === 'resume'
                ? 'running'
                : 'paused',
          endedAt: action === 'end' || action === 'reconcile' ? stamp : null,
          needsFinalization: false,
        },
      };
      return of(structuredClone(current));
    },
    claimBreakNotice: () => {
      calls.push('notice');
      const announce = !current.break.notifiedAt;
      current.break.notifiedAt = stamp;
      current.editVersion = 'version-4';
      return of({ session: structuredClone(current), announce });
    },
    ...overrides,
  };
  const make = () =>
    createEnvironmentInjector(
      [
        FocusTimer,
        { provide: FocusApi, useValue: api },
        { provide: ToastService, useValue: { show: (message) => notices.push(message) } },
      ],
      Injector.NULL,
    );
  const injectors = [make()];
  const timer = injectors[0].get(FocusTimer);
  await new Promise(setImmediate);
  return {
    timer,
    api,
    calls,
    notices,
    get current() {
      return current;
    },
    set current(value) {
      current = value;
    },
    async another() {
      const i = make();
      injectors.push(i);
      const value = i.get(FocusTimer);
      await new Promise(setImmediate);
      return value;
    },
    async flush() {
      await new Promise(setImmediate);
      await new Promise(setImmediate);
    },
    destroy() {
      for (const i of injectors) if (!i.destroyed) i.destroy();
      Object.assign(globalThis, saved);
    },
  };
}
test('break foreground keeps the parent identity, task protection and fractional Focus duration', async () => {
  const f = await fixture(row());
  try {
    await f.timer.startBreak(5);
    assert.equal(f.timer.snapshot().sessionId, 'parent');
    assert.equal(f.timer.snapshot().taskRef, '2026-12-06:read');
    assert.equal(f.timer.seconds(), 1);
    assert.equal(f.timer.foreground().kind, 'break');
    assert.equal(f.timer.snapshot().confirmedMilliseconds, 1333);
    assert.equal(f.timer.canStartBreak(), false);
    await f.timer.change('pause');
    assert.equal(f.timer.state(), 'paused');
    assert.equal(f.timer.snapshot().state, 'paused');
    await f.timer.change('resume');
    assert.equal(f.timer.state(), 'running');
    assert.equal(f.timer.snapshot().state, 'paused');
  } finally {
    f.destroy();
  }
});
test('natural completion returns to paused Focus without producing a saved Focus session', async () => {
  const f = await fixture({ ...row(), break: br() });
  try {
    f.timer.wallNow.set(Date.now() + 301000);
    assert.equal(f.timer.break().needsFinalization, true);
    assert.equal(f.timer.foreground().kind, 'focus');
    assert.equal(f.timer.state(), 'paused');
    await f.timer.finalizeBreak();
    await f.flush();
    assert.equal(f.timer.snapshot().confirmedMilliseconds, 1333);
    assert.equal(f.timer.lastSaved(), null);
    assert.deepEqual(f.calls, ['reconcile', 'notice']);
    assert.deepEqual(f.notices, ['Break finished.']);
  } finally {
    f.destroy();
  }
});
test('simultaneous tabs and reloads use a single persisted notification claim', async () => {
  const f = await fixture({ ...row(), break: br('stopped') });
  try {
    await f.another();
    await f.flush();
    assert.equal(f.notices.length, 1);
    await f.another();
    await f.flush();
    assert.equal(f.notices.length, 1);
    assert.ok(f.current.break.notifiedAt);
  } finally {
    f.destroy();
  }
});
test('ambiguous break creation reconciles through a read and never creates another break', async () => {
  const f = await fixture(row());
  try {
    f.api.startBreak = (parent, id) => {
      f.calls.push('start');
      f.current = { ...f.current, break: { ...br(), breakId: id }, editVersion: 'committed' };
      return throwError(() => new HttpErrorResponse({ status: 0 }));
    };
    await f.timer.startBreak(5);
    assert.equal(f.timer.onBreak(), true);
    assert.equal(f.timer.snapshot().editVersion, 'committed');
    await f.timer.startBreak(5);
    assert.deepEqual(f.calls, ['start']);
  } finally {
    f.destroy();
  }
});
test('paused break recovery and hidden/closed tabs never send Focus lifecycle commands', async () => {
  const f = await fixture({ ...row(), break: br('paused') });
  try {
    f.timer.wallNow.set(Date.now() + 86400000);
    assert.equal(f.timer.break().elapsedMilliseconds, 0);
    assert.equal(f.timer.snapshot().confirmedMilliseconds, 1333);
    globalThis.document.visibilityState = 'hidden';
    globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
    globalThis.window.dispatchEvent(new globalThis.Event('pagehide'));
    await f.flush();
    assert.deepEqual(f.calls, []);
  } finally {
    f.destroy();
  }
});

test('a fast browser clock only requests server reconciliation and cannot end a break early', async () => {
  const f = await fixture({ ...row(), break: br() });
  try {
    f.api.breakCommand = (parent, id, action) => {
      f.calls.push(action);
      return of(structuredClone(f.current));
    };
    f.timer.wallNow.set(Date.now() + 301000);
    await f.timer.finalizeBreak();
    await f.flush();
    assert.deepEqual(f.calls, ['reconcile']);
    assert.equal(f.timer.onBreak(), true);
    assert.equal(f.timer.state(), 'running');
    assert.deepEqual(f.notices, []);
  } finally {
    f.destroy();
  }
});
