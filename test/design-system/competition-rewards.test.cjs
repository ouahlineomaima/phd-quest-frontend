const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  ts = require('typescript'),
  path = require('node:path');
test('accounting refreshes coalesce, retain a trigger during an in-flight read and survive a response snapshot', () => {
  const exports = {},
    microtasks = [];
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(
        path.join(__dirname, '../../src/app/core/services/gamification.service.ts'),
        'utf8',
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          experimentalDecorators: true,
        },
      },
    ).outputText,
    {
      exports,
      Date,
      queueMicrotask: (f) => microtasks.push(f),
      require: () => ({ Injectable: () => (c) => c }),
    },
  );
  const proto = exports.GamificationState.prototype;
  let reads = 0;
  const s = {
    loading: () => false,
    destroyRef: { destroyed: false },
    refreshQueued: false,
    refreshAfterRead: false,
    refresh: () => reads++,
  };
  proto.queueRefresh.call(s);
  proto.queueRefresh.call(s);
  assert.equal(microtasks.length, 1);
  microtasks.shift()();
  assert.equal(reads, 1);
  s.loading = () => true;
  proto.queueRefresh.call(s);
  assert.equal(s.refreshAfterRead, true);
  assert.equal(microtasks.length, 0);
  let accepted;
  Object.assign(s, {
    summary: { set: (v) => (accepted = v) },
    loading: { set: () => {} },
    error: { set: () => {} },
    queueRefresh: () => proto.queueRefresh.call({ ...s, loading: () => false }),
  });
  const snapshot = { freezeBalance: 3 };
  proto.accept.call(s, snapshot);
  assert.equal(accepted, snapshot);
  assert.equal(s.refreshAfterRead, false);
  assert.equal(microtasks.length, 1);
  microtasks.shift()();
  assert.equal(reads, 2);
});
