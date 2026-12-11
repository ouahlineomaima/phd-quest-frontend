const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
function load(relative) {
  const file = path.resolve('src/app', relative),
    mod = new Module(file);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return mod.exports;
}
const { workloadMaximum, skillDistribution } = load('features/dashboard/dashboard.models.ts');
const { researchDate, researchTimestamp, researchNumber } = load(
  'shared/formatting/research-format.ts',
);
test('workload scale includes recorded values larger than plans and preserves small/zero weeks', () => {
  assert.equal(
    workloadMaximum([
      { plannedMinutes: 45, actualMinutes: 180 },
      { plannedMinutes: 60, actualMinutes: 0 },
    ]),
    180,
  );
  assert.equal(workloadMaximum([{ plannedMinutes: 15, actualMinutes: 5 }]), 15);
  assert.equal(workloadMaximum([{ plannedMinutes: 0, actualMinutes: 0 }]), 1);
  assert.equal(workloadMaximum([]), 1);
});
test('skill distribution preserves the server’s active totals and levels 1–3 / level 4 definitions', () => {
  const distribution = skillDistribution({ totalActive: 24, inDevelopment: 8, advanced: 2 });
  assert.deepEqual(
    distribution.map((row) => row.count),
    [14, 8, 2],
  );
  assert.equal(
    distribution.reduce((sum, row) => sum + row.count, 0),
    24,
  );
  assert.deepEqual(
    skillDistribution({ totalActive: 0, inDevelopment: 0, advanced: 0 }).map((row) => row.count),
    [0, 0, 0],
  );
});
test('English formatting distinguishes calendar dates from instants in the workspace timezone', () => {
  assert.equal(researchDate('2026-12-03'), '3 Dec 2026');
  assert.equal(researchDate('2026-12-03', true), 'Thursday, 3 Dec 2026');
  assert.equal(researchTimestamp('2026-12-02T23:30:00Z', 'Etc/GMT-1'), '3 Dec 2026, 00:30');
  assert.equal(researchDate('unavailable'), 'Date unavailable');
  assert.equal(researchNumber(1.9, 1), '1.9');
  assert.equal(researchNumber(1234), '1,234');
});
