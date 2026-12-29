const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core');
const { Subject } = require('rxjs');
const root = path.resolve(__dirname, '../../src');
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
const { AchievementsState } = require('../../src/app/core/services/achievements.service.ts');
const { ResearchApi } = require('../../src/app/core/services/research-api.ts');
const { ToastService } = require('../../src/app/core/services/toast.service.ts');
const row = (code, unlocked = false) => ({
  code,
  title: code,
  description: 'Saved research evidence',
  icon: 'trophy',
  unlockedAt: unlocked ? '2026-12-06T12:00:00Z' : null,
});
function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const oldWindow = globalThis.window,
    oldDocument = globalThis.document;
  globalThis.window = new globalThis.EventTarget();
  globalThis.document = Object.assign(new globalThis.EventTarget(), { visibilityState: 'visible' });
  const reads = [],
    notices = [];
  const injector = createEnvironmentInjector(
    [
      AchievementsState,
      {
        provide: ResearchApi,
        useValue: {
          get: (endpoint) => {
            assert.equal(endpoint, 'achievements');
            const stream = new Subject();
            reads.push(stream);
            return stream;
          },
        },
      },
      {
        provide: ToastService,
        useValue: {
          beginActionFeedback: () => () => {},
          showAchievement: (item) => notices.push(item.code),
          clearAchievements: () => {
            notices.length = 0;
          },
        },
      },
    ],
    Injector.NULL,
  );
  t.after(() => {
    if (!injector.destroyed) injector.destroy();
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  });
  return { state: injector.get(AchievementsState), reads, notices, injector };
}
test('historical loads stay silent; successful bursts coalesce and only locked-to-unlocked transitions notify', (t) => {
  const f = fixture(t);
  f.reads[0].next([row('historical', true), row('new'), row('other')]);
  assert.deepEqual(f.notices, []);
  f.state.changed(false);
  f.state.changed(false);
  t.mock.timers.tick(100);
  assert.equal(f.reads.length, 2);
  f.reads[1].next([row('historical', true), row('new', true), row('other', true)]);
  assert.deepEqual(f.notices, ['new', 'other']);
  f.state.changed(false);
  t.mock.timers.tick(100);
  f.reads[2].next([row('historical', true), row('new', true), row('other', true)]);
  assert.deepEqual(f.notices, ['new', 'other']);
  f.state.load();
  f.reads[3].next([row('historical', true), row('new', true), row('other', true)]);
  assert.deepEqual(f.notices, ['new', 'other']);
});
test('immediate navigation and a concurrent quiet read cannot swallow a successful unlock notification', (t) => {
  const f = fixture(t);
  f.reads[0].next([row('a'), row('b')]);
  f.state.changed(false);
  f.state.load();
  f.reads[1].next([row('a', true), row('b')]);
  assert.deepEqual(f.notices, ['a']);
  t.mock.timers.tick(100);
  assert.equal(f.reads.length, 2);
  f.state.load();
  f.state.changed(false);
  f.reads[2].next([row('a', true), row('b', true)]);
  f.reads[3].next([row('a', true), row('b', true)]);
  assert.deepEqual(f.notices, ['a', 'b']);
});
test('mutations during a pending read queue one reconciliation; historical restores invalidate pending notification baselines', (t) => {
  const f = fixture(t);
  f.state.changed(false);
  t.mock.timers.tick(100);
  assert.equal(f.reads.length, 1);
  f.reads[0].next([row('a')]);
  assert.equal(f.reads.length, 2);
  f.state.changed(true);
  f.reads[1].next([row('a', true)]);
  assert.equal(f.reads.length, 3);
  f.reads[2].next([row('a', true)]);
  assert.deepEqual(f.notices, []);
});
test('failed reads retain the last collection, recover explicitly and cancel on account-scope destruction', (t) => {
  const f = fixture(t);
  f.reads[0].next([row('a')]);
  f.state.changed(false);
  t.mock.timers.tick(100);
  f.reads[1].error(new Error('offline'));
  assert.equal(f.state.items()[0].unlockedAt, null);
  assert.ok(f.state.error());
  f.state.load();
  f.reads[2].next([row('a', true)]);
  assert.equal(f.state.error(), '');
  assert.deepEqual(f.notices, []);
  f.state.changed(false);
  t.mock.timers.tick(100);
  f.injector.destroy();
  f.reads[3].next([row('a', true), row('b', true)]);
  assert.deepEqual(f.notices, []);
});
test('achievement notices queue individually, pause on focus/hover, resist generic eviction and clear across sessions', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const injector = createEnvironmentInjector([ToastService], Injector.NULL);
  t.after(() => injector.destroy());
  const service = injector.get(ToastService);
  const first = service.showAchievement(row('a'));
  service.showAchievement(row('b'));
  service.showAchievement(row('a'));
  assert.equal(service.items().filter((item) => item.achievement).length, 1);
  service.pause(first, 'focus');
  t.mock.timers.tick(10000);
  assert.equal(service.items()[0].achievement.code, 'a');
  service.resume(first, 'focus');
  t.mock.timers.tick(6000);
  assert.equal(service.items()[0].achievement.code, 'b');
  for (let i = 0; i < 8; i++) service.show('Message ' + i);
  assert.equal(service.items().filter((item) => item.achievement).length, 1);
  assert.ok(service.items().length <= 4);
  service.showAchievement(row('c'));
  service.clear();
  assert.deepEqual(service.items(), []);
  service.showAchievement(row('a'));
  assert.equal(service.items()[0].achievement.code, 'a');
});
