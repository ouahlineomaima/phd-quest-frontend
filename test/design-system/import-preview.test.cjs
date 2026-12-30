const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
const file = path.resolve('src/app/features/weekly-plan/models/import-preview.ts'),
  compiled = new Module(file, module);
compiled._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  file,
);
const { importGoalView } = compiled.exports;
const plan = {
  schemaVersion: 2,
  weekId: '2027-01-03',
  goals: [
    { id: 'new', title: 'New goal' },
    { id: 'reuse', title: 'File title' },
    { id: 'skip', title: 'Skipped goal' },
  ],
  tasks: [{ id: 'task', goalRefs: ['new', 'reuse', 'skip', 'unknown'] }],
};
const review = {
  goals: [
    { sourceId: 'new', action: 'create', goalId: 'new-id' },
    { sourceId: 'reuse', action: 'reuse', goalId: 'saved-id' },
    { sourceId: 'skip', action: 'skip' },
  ],
  eligibleGoals: [{ id: 'saved-id', title: 'Actual saved title' }],
  savedTaskGoals: [],
};
test('effective preview excludes skipped/unknown refs and shows the saved reused title', () => {
  const view = importGoalView(plan, review, [], {});
  assert.deepEqual(
    view.tasks[0].linkedGoals.map((goal) => goal.title),
    ['New goal', 'Actual saved title'],
  );
  assert.equal(view.associationCount, 2);
  assert.equal(view.warnings.length, 2);
  assert.equal(view.goals[2].label, 'Skip goal');
});
test('draft edits immediately synchronize task cards, counts and warnings before another preview', () => {
  const view = importGoalView(
    plan,
    review,
    [
      { sourceId: 'new', action: 'skip' },
      { sourceId: 'skip', action: 'create' },
    ],
    { task: ['new', 'skip'] },
  );
  assert.equal(view.associationCount, 1);
  assert.equal(view.tasks[0].linkedGoals[0].title, 'Skipped goal');
  assert.equal(view.warnings.length, 1);
});
test('saved additive associations survive removal/skip and reused aliases are deduplicated', () => {
  const baseline = {
    ...review,
    savedTaskGoals: [{ taskId: 'task', goals: [{ id: 'saved-id', title: 'Actual saved title' }] }],
  };
  const skipped = importGoalView(plan, baseline, [{ sourceId: 'reuse', action: 'skip' }], {
    task: [],
  });
  assert.equal(skipped.associationCount, 1);
  const alias = {
    ...plan,
    goals: [
      { id: 'reuse', title: 'A' },
      { id: 'alias', title: 'B' },
    ],
    tasks: [{ id: 'task', goalRefs: ['reuse', 'alias'] }],
  };
  const view = importGoalView(
    alias,
    baseline,
    [{ sourceId: 'alias', action: 'reuse', goalId: 'saved-id' }],
    {},
  );
  assert.equal(view.associationCount, 1);
});
test('reuse needs a selected eligible goal and duplicate-title decisions remain unresolved', () => {
  const view = importGoalView(plan, review, [{ sourceId: 'reuse', action: 'reuse' }], {
    task: ['reuse'],
  });
  assert.equal(view.associationCount, 0);
  assert.equal(view.goals[1].effective, false);
  const decision = importGoalView(
    plan,
    { ...review, goals: [{ sourceId: 'new', action: 'decision' }] },
    [],
    { task: ['new'] },
  );
  assert.equal(decision.associationCount, 0);
  assert.equal(decision.goals[0].label, 'Choose an action');
});
test('task-only/standalone files and legacy v1 data remain safe to display', () => {
  assert.equal(
    importGoalView({ ...plan, goals: [] }, undefined, [], { task: [] }).associationCount,
    0,
  );
  assert.equal(importGoalView({ ...plan, tasks: [] }, review, [], {}).goals.length, 3);
  assert.deepEqual(
    importGoalView({ schemaVersion: 1, objectives: ['Legacy'], tasks: [] }, undefined, [], {})
      .goals,
    [],
  );
});
