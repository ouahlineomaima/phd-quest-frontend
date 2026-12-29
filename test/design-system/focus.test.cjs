const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector, signal } = require('@angular/core');
const { of, Subject } = require('rxjs');
const { HttpErrorResponse } = require('@angular/common/http');
const root = path.resolve(__dirname, '../../src'),
  original = Module._extensions['.ts'];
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
const { Pagination } = require('../../src/app/shared/components/pagination.ts');
const { Focus } = require('../../src/app/features/focus/focus.ts');
const { TaskLinksPicker } = require('../../src/app/features/goals/task-links-picker.ts');
const { researchDuration } = require('../../src/app/shared/formatting/research-format.ts');
test('shared pagination bounds page numbers, result ranges, page sizes and empty lists', () => {
  const injector = createEnvironmentInjector([Pagination], Injector.NULL);
  try {
    const pager = injector.get(Pagination);
    pager.page = signal(1);
    pager.size = signal(10);
    pager.total = signal(106);
    assert.deepEqual(pager.numbers(), [1, 2, 3, 4, 5]);
    assert.equal(pager.end(), 10);
    pager.page.set(8);
    assert.deepEqual(pager.numbers(), [6, 7, 8, 9, 10]);
    pager.page.set(999);
    assert.equal(pager.current(), 11);
    assert.equal(pager.end(), 106);
    pager.size.set(50);
    assert.equal(pager.pages(), 3);
    assert.equal(pager.current(), 3);
    pager.size.set(0);
    assert.equal(pager.pageSize(), 10);
    pager.total.set(0);
    assert.equal(pager.current(), 1);
    assert.equal(pager.end(), 0);
    assert.deepEqual(pager.numbers(), [1]);
  } finally {
    injector.destroy();
  }
});
test('single task mode replaces selections; multi-selection behavior and selections across filtering are retained', () => {
  const picker = Object.create(TaskLinksPicker.prototype),
    values = [];
  picker.disabled = () => false;
  picker.selected = () => ['2026-12-06:one'];
  picker.single = () => true;
  picker.changed = { emit: (value) => values.push(value) };
  picker.error = signal('');
  picker.toggle('2026-12-13:two', true);
  assert.deepEqual(values.pop(), ['2026-12-13:two']);
  picker.single = () => false;
  picker.toggle('2026-12-13:two', true);
  assert.deepEqual(values.pop(), ['2026-12-06:one', '2026-12-13:two']);
  picker.disabled = () => true;
  picker.toggle('2026-12-13:two', true);
  assert.deepEqual(values, []);
});
test('readable durations retain seconds without changing measured or effective values', () => {
  assert.equal(researchDuration(3661, true), '1h 1m 1s');
  assert.equal(researchDuration(5400), '1h 30m');
  assert.equal(researchDuration(9, true), '9s');
  assert.equal(researchDuration(0), '0m');
  assert.equal(researchDuration(-1), 'Duration unavailable');
});
function editor(api = {}) {
  const focus = Object.create(Focus.prototype),
    calls = [];
  Object.assign(focus, {
    preview: signal({
      session: {
        sessionId: 'owned',
        editVersion: 'version-1',
        focusedSeconds: 125,
        taskRef: '2026-12-06:one',
      },
      task: { status: 'pending', manualActualMinutes: 3, title: 'Study' },
    }),
    effectiveMinutes: '2',
    initialMinutes: '2',
    applying: signal(false),
    reviewLoading: signal(false),
    conflict: signal(false),
    reviewSession: signal(null),
    applyError: signal(''),
    message: signal(''),
    toasts: { show: (text, tone) => calls.push(['toast', text, tone]) },
    completionSuggestion: signal(null),
    completionError: signal(''),
    timer: { lastSaved: signal(null) },
    destroy: { onDestroy: () => () => {} },
    api: {
      correct: (session, minutes) => {
        calls.push(['correct', session.editVersion, minutes]);
        return of({});
      },
      ...api,
    },
    closeReview: () => calls.push('close'),
    load: () => calls.push('reload'),
    page: 3,
  });
  return { focus, calls };
}
test('duration corrections validate whole minutes, retain the history page and never apply task time', () => {
  const { focus, calls } = editor();
  for (const value of ['', '-1', '1.5', '1441']) {
    focus.effectiveMinutes = value;
    assert.equal(focus.validCorrection(), false);
  }
  focus.effectiveMinutes = '0';
  assert.equal(focus.validCorrection(), true);
  focus.effectiveMinutes = '65';
  focus.saveWithoutApplying({});
  assert.deepEqual(calls, [
    ['correct', 'version-1', 65],
    'close',
    ['toast', 'Session and correction saved without applying task time.', 'success'],
    'reload',
  ]);
  assert.equal(focus.page, 3);
});
test('a failed application retains the draft and requires conflict inspection before another save', () => {
  const pending = new Subject(),
    sent = [];
  const { focus } = editor({
    apply: (...args) => {
      sent.push(args);
      return pending;
    },
  });
  focus.apply({});
  assert.equal(focus.applying(), true);
  assert.deepEqual(sent[0], ['owned', 2, 'version-1', 3]);
  pending.error(new HttpErrorResponse({ status: 409, error: { message: 'Task time changed' } }));
  assert.equal(focus.effectiveMinutes, '2');
  assert.equal(focus.conflict(), true);
  focus.apply({});
  assert.equal(sent.length, 1);
  focus.api.preview = () =>
    of({
      session: { sessionId: 'owned', editVersion: 'version-2', focusedSeconds: 125 },
      task: { manualActualMinutes: 4 },
      proposedMinutes: 1,
    });
  focus.openApplication({ sessionId: 'owned' }, { open: true }, true);
  assert.equal(focus.effectiveMinutes, '2');
  assert.equal(focus.preview().session.editVersion, 'version-2');
  assert.equal(focus.conflict(), false);
});

test('Focus task-time feedback is published once per confirmed action, never by subsequent refreshes', () => {
  let applications = 0;
  const { focus, calls } = editor({
    apply: () => {
      applications++;
      return of({ taskRef: '2026-12-06:one', taskTitle: 'Study' });
    },
  });
  focus.apply({});
  assert.equal(applications, 1);
  assert.deepEqual(
    calls.filter((c) => Array.isArray(c) && c[0] === 'toast'),
    [['toast', 'Focus duration added to task.', 'success']],
  );
  focus.load();
  focus.load();
  focus.timer.lastSaved.set(null);
  assert.equal(applications, 1);
  assert.equal(calls.filter((c) => Array.isArray(c) && c[0] === 'toast').length, 1);
  focus.preview.update((p) => ({ ...p, session: { ...p.session, sessionId: 'second-action' } }));
  focus.apply({});
  assert.equal(applications, 2);
  assert.equal(
    calls.filter((c) => Array.isArray(c) && c[0] === 'toast').length,
    2,
    'a legitimate subsequent action can show identical copy',
  );
});
test('cancelling a correction protects its draft without discarding or pausing a timer', () => {
  const { focus, calls } = editor(),
    oldWindow = globalThis.window;
  try {
    globalThis.window = { confirm: () => false };
    focus.effectiveMinutes = '20';
    focus.applicationDialog = () => ({ nativeElement: { open: true } });
    assert.equal(focus.canLeave(), false);
    focus.cancelReview({});
    assert.deepEqual(calls, []);
    globalThis.window.confirm = () => true;
    focus.cancelReview({});
    assert.deepEqual(calls, ['close']);
  } finally {
    globalThis.window = oldWindow;
  }
});
