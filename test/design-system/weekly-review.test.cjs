const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript');
const { Subject } = require('rxjs');
function load(file, deps = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    { exports, require: (name) => deps[name] ?? {}, ...globals },
  );
  return exports;
}
const models = load('src/app/features/weekly-plan/models/weekly-review.models.ts');
const signal = (value) =>
  Object.assign(() => value, {
    set: (next) => {
      value = next;
    },
  });
let leaveResult = false,
  prompts = 0;
const { WeeklyReview } = load(
  'src/app/features/weekly-plan/weekly-review.ts',
  {
    '@angular/core': { Component: () => (c) => c, HostListener: () => () => {} },
    '@angular/core/rxjs-interop': { takeUntilDestroyed: () => (source) => source },
    '../../core/services/research-api': { researchError: () => 'Request failed.' },
    './models/weekly-review.models': models,
  },
  {
    window: {
      confirm: () => {
        prompts++;
        return leaveResult;
      },
    },
  },
);
const review = () => ({
  plan: { id: 'one' },
  revision: 1,
  status: 'draft',
  satisfaction: null,
  reflections: { wentWell: '', challenges: '', learned: '', estimates: '', improvements: '' },
  summary: { earnedXp: 20 },
  completedAt: null,
});
test('entry labels follow saved lifecycle; editable answers cannot mutate the saved review', () => {
  assert.equal(models.reviewAction(), 'Start review');
  assert.equal(models.reviewAction('draft'), 'Continue review');
  assert.equal(models.reviewAction('completed'), 'View review');
  const saved = review(),
    answers = models.reviewAnswers(saved);
  answers.reflections.learned = 'Draft';
  assert.equal(saved.reflections.learned, '');
  assert.equal(answers.satisfaction, null);
});
test('explicit save submits once; rejected/uncertain mutations retain answers and cannot retry automatically', () => {
  const response = new Subject(),
    calls = [],
    saved = review();
  const target = {
    id: 'one',
    review: signal(saved),
    answers: signal(models.reviewAnswers(saved)),
    busy: signal(false),
    loading: signal(false),
    uncertain: signal(false),
    error: signal(''),
    api: {
      change: (...args) => {
        calls.push(args);
        return response;
      },
    },
    destroy: {},
    toast: { show: () => assert.fail('No success on failure') },
  };
  WeeklyReview.prototype.save.call(target, 'draft');
  WeeklyReview.prototype.save.call(target, 'draft');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2].revision, 1);
  response.error(new Error('uncertain'));
  assert.equal(target.busy(), false);
  assert.equal(target.uncertain(), true);
  assert.ok(target.answers());
  assert.match(target.error(), /saved state/);
  WeeklyReview.prototype.save.call(target, 'complete');
  assert.equal(calls.length, 1);
});
test('completed reflection cancellation restores original answers and never submits', () => {
  const saved = { ...review(), status: 'completed', completedAt: '2027-01-01T12:00:00Z' };
  const target = {
    review: signal(saved),
    answers: signal({ ...models.reviewAnswers(saved), satisfaction: 5 }),
    editing: signal(true),
    uncertain: signal(false),
    busy: signal(false),
    error: signal(''),
    accept: WeeklyReview.prototype.accept,
  };
  WeeklyReview.prototype.cancel.call(target);
  assert.equal(target.answers().satisfaction, null);
  assert.equal(target.editing(), false);
  assert.equal(target.review().completedAt, saved.completedAt);
  assert.equal(target.review().summary.earnedXp, 20);
});
test('unsaved navigation and beforeunload protect draft; busy action cannot leave', () => {
  const target = { busy: signal(false), dirty: signal(true) };
  leaveResult = false;
  assert.equal(WeeklyReview.prototype.canLeave.call(target), false);
  leaveResult = true;
  assert.equal(WeeklyReview.prototype.canLeave.call(target), true);
  const before = prompts;
  target.busy.set(true);
  assert.equal(WeeklyReview.prototype.canLeave.call(target), false);
  assert.equal(prompts, before);
  let prevented = false;
  WeeklyReview.prototype.beforeUnload.call(target, {
    preventDefault: () => {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
});

test('success feedback uses exact action wording once, only after confirmed writes', () => {
  for (const [action, message] of [
    ['draft', 'Weekly review draft saved.'],
    ['complete', 'Weekly review completed.'],
    ['edit', 'Weekly review updated.'],
  ]) {
    const response = new Subject(),
      feedback = [],
      saved = review();
    const target = {
      id: 'one',
      review: signal(saved),
      answers: signal(models.reviewAnswers(saved)),
      editing: signal(action === 'edit'),
      busy: signal(false),
      loading: signal(false),
      uncertain: signal(false),
      error: signal(''),
      destroy: {},
      api: { change: () => response },
      accept: WeeklyReview.prototype.accept,
      toast: { show: (...args) => feedback.push(args) },
    };
    WeeklyReview.prototype.save.call(target, action);
    assert.equal(feedback.length, 0);
    WeeklyReview.prototype.save.call(target, action);
    response.next({ ...saved, revision: 2 });
    response.complete();
    assert.deepEqual(feedback, [[message, 'success']]);
    WeeklyReview.prototype.cancel.call(target);
    assert.equal(feedback.length, 1);
  }
});
