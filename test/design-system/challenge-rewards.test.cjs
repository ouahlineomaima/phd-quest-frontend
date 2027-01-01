const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript');
function load(file) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../../', file), 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    { exports, Date, Intl, require: () => ({ Component: () => (c) => c }) },
  );
  return exports;
}
function signal(v) {
  const s = () => v;
  s.set = (n) => (v = n);
  s.update = (f) => (v = f(v));
  return s;
}
test('overlap recovery invalidates conflicts on structural fields but never clears stale/uncertain guards', () => {
  const { Challenges } = load('src/app/features/challenges/challenges.ts');
  for (const key of ['metric', 'target', 'startDate', 'deadline']) {
    const c = {
      draft: signal({}),
      formError: signal('overlap'),
      blocked: signal(true),
      formEpoch: 0,
      overlapConflict: true,
    };
    Challenges.prototype.field.call(c, key, 'changed');
    assert.equal(c.blocked(), false);
    assert.equal(c.formError(), '');
    assert.equal(c.formEpoch, 1);
  }
  const stale = {
    draft: signal({}),
    formError: signal('stale proof'),
    blocked: signal(true),
    formEpoch: 0,
    overlapConflict: false,
  };
  Challenges.prototype.field.call(stale, 'metric', 'xp');
  assert.equal(stale.blocked(), true);
  assert.equal(stale.formError(), 'stale proof');
  const validation = {
    draft: signal({}),
    formError: signal('Invalid field'),
    blocked: signal(true),
    formEpoch: 0,
    overlapConflict: false,
    formValidationError: true,
  };
  Challenges.prototype.field.call(validation, 'manualUnit', 'papers');
  assert.equal(validation.blocked(), false);
});
test('upcoming countdown refers to start, including singular days, independently of deadline', () => {
  const m = load('src/app/features/challenges/challenge.models.ts');
  assert.equal(
    m.challengeCountdown(
      { status: 'upcoming', startDate: '2027-01-01', deadline: '2027-02-01' },
      '2026-12-31',
    ),
    'Starts in 1 day',
  );
  assert.equal(
    m.challengeCountdown(
      { status: 'upcoming', startDate: '2027-01-03', deadline: '2027-02-01' },
      '2026-12-31',
    ),
    'Starts in 3 days',
  );
});
