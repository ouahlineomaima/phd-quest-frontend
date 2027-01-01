const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  ts = require('typescript');
function load(file) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    {
      exports,
      Date,
      Intl,
      require: () => ({ Component: () => (c) => c, Injectable: () => (c) => c }),
    },
  );
  return exports;
}
function signal(v) {
  const s = () => v;
  s.set = (n) => (v = n);
  return s;
}
test('streak units and actual week progress preserve daily fallback', () => {
  const { streakStatus } = load('src/app/core/services/gamification.service.ts');
  assert.equal(
    streakStatus({ streakMode: 'weekly', currentWeek: { activeDays: 2, requiredDays: 4 } }),
    '2 / 4 active days this week',
  );
  assert.equal(
    streakStatus({ currentStreak: 2, todayActivity: { taskCompletionCount: 0 } }),
    'Continue today',
  );
  assert.equal(
    streakStatus({ currentStreak: 0, todayActivity: { taskCompletionCount: 1 } }),
    'Active today',
  );
});
test('weekly choice defaults to four active days and guarded saves cannot double submit', () => {
  const { ResearchPreferences } = load('src/app/features/settings/research-preferences.ts'),
    s = {
      mode: signal('daily'),
      restDays: signal(0),
      message: signal(''),
      record: () => ({ revision: 1 }),
      busy: () => true,
      blocked: () => false,
    };
  ResearchPreferences.prototype.chooseMode.call(s, 'weekly');
  assert.equal(s.mode(), 'weekly');
  assert.equal(s.restDays(), 3);
  ResearchPreferences.prototype.save.call(s);
  s.busy = () => false;
  s.blocked = () => true;
  ResearchPreferences.prototype.save.call(s);
  ResearchPreferences.prototype.chooseMode.call(s, 'daily');
  assert.equal(s.restDays(), 0);
});
test('calendar distinguishes rest, weekly protection and actual activity', () => {
  const { dayStatus } = load('src/app/features/activity/activity.models.ts');
  assert.equal(dayStatus({ streakRestDay: true }), 'Rest day');
  assert.equal(dayStatus({ streakProtectedWeek: true }), 'Week protected by a Streak Freeze');
  assert.equal(dayStatus({ period: 'elapsed', streakEligible: true }), 'Streak-eligible activity');
});
test('discard restores saved/upcoming values; unchanged or blocked saves do not submit', () => {
  const { ResearchPreferences } = load('src/app/features/settings/research-preferences.ts'),
    s = {
      record: () => ({
        weeklyCapacityMinutes: 480,
        current: { mode: 'daily', restDays: 0 },
        upcoming: { mode: 'weekly', restDays: 2 },
      }),
      hours: signal(20),
      mode: signal('daily'),
      restDays: signal(3),
      busy: () => false,
      blocked: () => false,
      error: signal(''),
    };
  ResearchPreferences.prototype.discard.call(s);
  assert.equal(s.hours(), 8);
  assert.equal(s.mode(), 'weekly');
  assert.equal(s.restDays(), 2);
  s.dirty = () => false;
  ResearchPreferences.prototype.save.call(s);
});

test('weekly calendar preserves actual activity alongside whole-week protection and ongoing status', () => {
  const { dayStatus } = load('src/app/features/activity/activity.models.ts');
  const weeklyStreak = { status: 'protected', activeDays: 1, requiredDays: 4 };
  assert.match(
    dayStatus({ period: 'elapsed', streakEligible: true, weeklyStreak }),
    /^Qualifying activity; Week protected/,
  );
  assert.match(
    dayStatus({ period: 'elapsed', streakEligible: false, weeklyStreak }),
    /^No qualifying activity; Week protected/,
  );
  assert.match(
    dayStatus({ period: 'future', weeklyStreak: { ...weeklyStreak, status: 'ongoing' } }),
    /^Future date; Ongoing week/,
  );
});
