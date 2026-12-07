const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const ts = require('typescript'),
  rx = require('rxjs');
const root = path.resolve(__dirname, '../..');
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    setTimeout,
    clearTimeout,
    require: (name) => {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      throw Error('Unexpected dependency: ' + name);
    },
    ...globals,
  });
  return exports;
}
const modelFile = 'src/app/features/activity/activity.models.ts';
const models = load(modelFile);
const serial = (value) => JSON.parse(JSON.stringify(value));
const day = (value, metrics = {}) => ({
  date: value,
  period: 'elapsed',
  eligibleForConsistency: true,
  streakEligible: false,
  metrics: {
    xpEarned: 0,
    tasksCompleted: 0,
    focusSeconds: 0,
    goalValidations: 0,
    checkpointValidations: 0,
    ...metrics,
  },
});
test('Sunday-first alignment covers leap years and year boundaries without duplicated dates', () => {
  const days = Array.from({ length: 366 }, (_, i) => day(models.offsetDate('2024-01-01', i)));
  const columns = models.heatmapColumns(days);
  assert.equal(columns[0][0], null); // Monday January 1: Sunday slot is empty.
  assert.equal(columns[0][1].date, '2024-01-01');
  const actual = columns
    .flat()
    .filter(Boolean)
    .map((item) => item.date);
  assert.equal(new Set(actual).size, 366);
  assert.ok(actual.includes('2024-02-29'));
  assert.equal(actual.at(-1), '2024-12-31');
  assert.deepEqual(serial(models.monthRange(2024, 1)), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(serial(models.moveMonth(2026, 11, 1)), { year: 2027, month: 0 });
  assert.deepEqual(serial(models.moveMonth(2026, 0, -1)), { year: 2025, month: 11 });
  assert.equal(models.offsetDate('2027-01-01', -83), '2026-10-10');
  const years = models.yearChoices('2026-12-07');
  assert.equal(years.length, 41);
  assert.equal(years[0], 2006);
  assert.equal(years.at(-1), 2046);
  assert.deepEqual(
    serial(years),
    Array.from({ length: 41 }, (_, i) => 2006 + i),
  );
});
test('fixed five-level thresholds, positive fractional Focus and unavailable states', () => {
  for (const [metric, field, values, levels] of [
    ['xp', 'xpEarned', [0, 1, 5, 6, 15, 16, 30, 31], [0, 1, 1, 2, 2, 3, 3, 4]],
    ['tasks', 'tasksCompleted', [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 3, 4]],
    [
      'focus',
      'focusSeconds',
      [0, 0.5, 59, 60, 900, 901, 1800, 1801, 3600, 3601],
      [0, 1, 1, 1, 1, 2, 2, 3, 3, 4],
    ],
  ])
    values.forEach((value, i) =>
      assert.equal(models.intensity(day('2026-12-07', { [field]: value }), metric), levels[i]),
    );
  assert.equal(models.intensity({ ...day('2026-12-07'), metrics: null }, 'focus'), -1);
  assert.deepEqual(serial(models.METRIC_LEGENDS.focus), [
    '0 min',
    '1–15 min',
    '16–30 min',
    '31–60 min',
    '61+ min',
  ]);
  assert.equal(models.METRIC_LEGENDS.xp[4], '31+ XP');
  assert.equal(models.METRIC_LEGENDS.tasks[3], '3–4 tasks');
});
test('duration presentation keeps positive sub-minute work and recorded/unavailable distinctions', () => {
  assert.equal(models.focusDuration(30), '30 sec');
  assert.equal(models.focusDuration(0.5), '0.5 sec');
  assert.equal(models.focusDuration(3661), '1 h 1 min 1 sec');
  assert.equal(models.focusDuration(119.5), '1 min 59.5 sec');
  assert.match(models.dayStatus({ ...day('2026-12-07'), period: 'no-history' }), /unavailable/);
  assert.match(models.dayStatus({ ...day('2026-12-07'), period: 'future' }), /Future/);
  assert.match(models.dayStatus(day('2026-12-07')), /No recorded/);
});

const signal = (initial) => {
  let value = initial;
  const read = () => value;
  read.set = (next) => {
    value = next;
  };
  read.update = (work) => {
    value = work(value);
  };
  return read;
};
function fixture() {
  const apiToken = {},
    authToken = {},
    playerToken = {},
    destroyToken = {};
  const calls = [],
    cleanups = [],
    listeners = new Map();
  const auth = {
    generation: signal(1),
    state: signal({ kind: 'authenticated' }),
    researchChanged: new rx.Subject(),
    ended$: new rx.Subject(),
  };
  const api = {
    get: (url) => {
      const response = new rx.Subject();
      calls.push({ url, response });
      return response;
    },
  };
  const providers = new Map([
    [apiToken, api],
    [authToken, auth],
    [playerToken, { summary: signal(null) }],
    [destroyToken, { onDestroy: (fn) => cleanups.push(fn) }],
  ]);
  const environment = {
    addEventListener: (name, work) => listeners.set(name, work),
    removeEventListener: (name) => listeners.delete(name),
  };
  class StaleAuthentication extends Error {}
  const { ActivityData } = load(
    'src/app/core/services/activity.service.ts',
    {
      '@angular/core': {
        Injectable: () => (cls) => cls,
        DestroyRef: destroyToken,
        inject: (token) => providers.get(token),
        signal,
        effect: (work) => work(),
      },
      '@angular/core/rxjs-interop': { takeUntilDestroyed: () => (source) => source },
      rxjs: rx,
      './research-api': { ResearchApi: apiToken },
      '../auth/auth-session': { AuthSession: authToken, StaleAuthentication },
      './gamification.service': { GamificationState: playerToken },
    },
    { window: environment, document: { ...environment, visibilityState: 'visible' } },
  );
  return { data: new ActivityData(), calls, auth, clean: () => cleanups.forEach((fn) => fn()) };
}
test('private read cache shares in-flight requests; metric switching needs no API method', () => {
  const f = fixture();
  try {
    const values = [];
    f.data.daily('2026-01-01', '2026-12-31').subscribe((value) => values.push(value));
    f.data.daily('2026-01-01', '2026-12-31').subscribe((value) => values.push(value));
    assert.equal(f.calls.length, 1);
    f.calls[0].response.next({ days: [] });
    f.calls[0].response.complete();
    f.data.daily('2026-01-01', '2026-12-31').subscribe((value) => values.push(value));
    assert.equal(f.calls.length, 1);
    assert.equal(values.length, 3);
    f.data.events('2026-12-07', 'focus', 2, 5).subscribe();
    assert.match(f.calls[1].url, /type=focus&page=2&pageSize=5$/);
  } finally {
    f.clean();
  }
});
test('research notifications cancel stale reads and coalesce invalidation without polling', async () => {
  const f = fixture();
  try {
    const seen = [];
    f.data.detail('2026-12-07').subscribe((value) => seen.push(value));
    f.auth.researchChanged.next();
    f.auth.researchChanged.next();
    f.calls[0].response.next({ private: 'stale' });
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(seen.length, 0);
    assert.equal(f.data.revision(), 1);
    assert.equal(f.calls.length, 1); // Invalidation alone never fetches.
    f.data.detail('2026-12-07').subscribe();
    assert.equal(f.calls.length, 2);
  } finally {
    f.clean();
  }
});
test('auth generation changes cancel reads, clear private cache and refuse old-context reuse', () => {
  const f = fixture();
  try {
    let value, failure;
    f.data.summary(2026).subscribe((data) => {
      value = data;
    });
    f.auth.generation.set(2);
    f.auth.state.set({ kind: 'unauthenticated' });
    f.auth.ended$.next();
    f.calls[0].response.next({ private: 'old account' });
    assert.equal(value, undefined);
    f.data.summary(2026).subscribe({
      error: (error) => {
        failure = error;
      },
    });
    assert.equal(failure.constructor.name, 'StaleAuthentication');
    assert.equal(f.calls.length, 1);
  } finally {
    f.clean();
  }
});
test('heatmap, calendar and selected-day controls remain independent and reset server pages', () => {
  // Exercise the actual component methods without booting an unrelated application shell.
  const noop = {};
  const { Activity } = load('src/app/features/activity/activity.ts', {
    '@angular/core': { Component: () => (cls) => cls },
    '@angular/router': noop,
    rxjs: rx,
    '../../core/services/activity.service': noop,
    '../../core/services/gamification.service': noop,
    '../../core/services/gamification-calendar': noop,
    '../../core/services/research-api': noop,
    '../../shared/components/ui': noop,
    '../../shared/components/icon/icon': noop,
    '../../shared/components/tooltip': noop,
    '../../shared/components/pagination': noop,
    '../../shared/components/activity-heatmap': noop,
    '../../shared/formatting/research-format': noop,
    './activity.models': models,
  });
  const component = Object.create(Activity.prototype);
  Object.assign(component, {
    heatmapYear: signal(2026),
    calendarYear: signal(2024),
    calendarMonth: signal(1),
    selectedDate: signal('2026-12-07'),
    today: signal('2026-12-07'),
    minYear: () => 2006,
    maxYear: () => 2046,
    page: signal(3),
    pageSize: signal(5),
    eventType: signal('all'),
  });
  component.changeHeatmapYear(1);
  assert.equal(component.heatmapYear(), 2027);
  assert.equal(component.calendarYear(), 2024);
  assert.equal(component.calendarMonth(), 1);
  component.changeCalendar(-2);
  assert.equal(component.calendarYear(), 2023);
  assert.equal(component.calendarMonth(), 11);
  component.selectDate('2024-02-29');
  assert.equal(component.page(), 1);
  assert.equal(component.heatmapYear(), 2027);
  assert.equal(component.calendarYear(), 2023);
  component.page.set(4);
  component.filterEvents('focus');
  assert.equal(component.page(), 1);
  component.backToToday();
  assert.equal(component.calendarYear(), 2026);
  assert.equal(component.calendarMonth(), 11);
  assert.equal(component.heatmapYear(), 2027);
  assert.equal(component.selectedDate(), '2026-12-07');
  component.heatmapYear.set(2046);
  component.changeHeatmapYear(1);
  assert.equal(component.heatmapYear(), 2046);
  component.calendarYear.set(2046);
  component.calendarMonth.set(11);
  component.changeCalendar(1);
  component.changeCalendar(12);
  assert.equal(component.calendarYear(), 2046);
  assert.equal(component.calendarMonth(), 11);
  component.heatmapYear.set(2006);
  component.changeHeatmapYear(-1);
  assert.equal(component.heatmapYear(), 2006);
  component.calendarYear.set(2006);
  component.calendarMonth.set(0);
  component.changeCalendar(-1);
  component.changeCalendar(-12);
  assert.equal(component.calendarYear(), 2006);
  assert.equal(component.calendarMonth(), 0);
});

test('metric tooltip values show only the selected exact metric and concise missing states', () => {
  const value = day('2026-12-07', { xpEarned: 31, tasksCompleted: 2, focusSeconds: 30 });
  assert.equal(models.activityMetricValue(value, 'xp'), '31 XP earned');
  assert.equal(models.activityMetricValue(value, 'tasks'), '2 tasks completed');
  assert.equal(models.activityMetricValue(value, 'focus'), '30 sec Focus');
  assert.equal(
    models.activityMetricValue({ ...value, metrics: null, period: 'future' }, 'focus'),
    'Future · Focus',
  );
  assert.equal(
    models.activityMetricValue({ ...value, metrics: null, period: 'before-history' }, 'xp'),
    'Unavailable · XP',
  );
});
