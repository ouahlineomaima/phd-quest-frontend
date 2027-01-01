const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript');
const { Subject } = require('rxjs');
const root = path.resolve(__dirname, '../..');
function load(file, deps = {}, globals = {}) {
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
    Date,
    Intl,
    require: (name) => deps[name] ?? {},
    ...globals,
  });
  return exports;
}
const formatting = load('src/app/shared/formatting/workload-format.ts');
test('touch tooltip opens on completed tap rather than before native focus and scroll', () => {
  const { Tooltip } = load('src/app/shared/components/tooltip.ts', {
    '@angular/core': { Directive: () => (c) => c },
  });
  const shown = [],
    target = {
      atPointer: () => true,
      clearTimers() {},
      show: (value) => shown.push(value),
      touchClick: false,
      point: null,
    };
  Tooltip.prototype.touch.call(target, { pointerType: 'touch', clientX: 100, clientY: 50 });
  Tooltip.prototype.focusIn.call(target);
  assert.equal(shown.length, 0);
  Tooltip.prototype.activate.call(target);
  assert.deepEqual(shown, [true]);
  assert.equal(target.touchClick, false);
});
test('workload chart uses evenly spaced duration ticks and readable UTC week-start dates', () => {
  const { workloadChartAxis, workloadWeekLabel } = load(
    'src/app/features/activity/workload-analysis.ts',
    { '@angular/core': { Component: () => (c) => c } },
  );
  for (const maximum of [0, 60, 135, 241, 1300]) {
    const ticks = workloadChartAxis(maximum);
    assert.equal(ticks.length, 5);
    assert.equal(ticks[0], 0);
    assert.ok(ticks[4] >= maximum);
    for (let i = 1; i < ticks.length; i++) assert.equal(ticks[i] - ticks[i - 1], ticks[1]);
  }
  assert.equal(workloadWeekLabel('2026-12-13'), 'Dec 13');
  assert.equal(workloadWeekLabel('2027-01-03'), 'Jan 3');
});
test('pointer tooltip stays near interaction and clamps at viewport edges; keyboard uses anchor', () => {
  const { Tooltip } = load(
    'src/app/shared/components/tooltip.ts',
    { '@angular/core': { Directive: () => (c) => c } },
    { innerWidth: 400, innerHeight: 300 },
  );
  const style = {},
    target = {
      panel: {
        matches: () => true,
        getBoundingClientRect: () => ({ width: 150, height: 50 }),
        style,
      },
      host: { getBoundingClientRect: () => ({ left: 80, width: 60, bottom: 250 }) },
      visibleAnchor: () => true,
      atPointer: () => true,
      point: { x: 100, y: 80 },
    };
  Tooltip.prototype.position.call(target);
  assert.equal(style.left, '112px');
  assert.equal(style.top, '92px');
  target.point = { x: 390, y: 295 };
  Tooltip.prototype.position.call(target);
  assert.ok(parseFloat(style.left) >= 8 && parseFloat(style.left) + 150 <= 392);
  assert.ok(parseFloat(style.top) >= 8 && parseFloat(style.top) + 50 <= 292);
  target.point = null;
  Tooltip.prototype.position.call(target);
  assert.equal(style.left, '122px');
});
const signal = (initial) => {
  let value = initial;
  const s = () => value;
  s.set = (v) => (value = v);
  s.update = (fn) => (value = fn(value));
  return s;
};
function fixture() {
  const effects = [],
    calls = [],
    streams = [];
  const input = signal;
  input.required = () => signal(undefined);
  const core = {
    Component: () => (c) => c,
    input,
    signal,
    computed: (fn) => fn,
    effect: (fn) => effects.push(fn),
    untracked: (fn) => fn(),
    inject: () => ({
      workload: (q) => {
        calls.push(q);
        const s = new Subject();
        streams.push(s);
        return s;
      },
    }),
  };
  const { WorkloadOverview } = load('src/app/shared/components/workload-overview.ts', {
    '@angular/core': core,
    '../formatting/workload-format': formatting,
    '../../core/services/research-api': {
      ResearchApi: class {},
      researchError: () => 'Request failed.',
    },
  });
  const c = new WorkloadOverview();
  return { c, calls, streams, effects };
}
test('workload duration and usage format fractional and zero values safely', () => {
  assert.equal(formatting.workloadDuration(90.2), '1h 30m');
  assert.equal(formatting.workloadDuration(60), '1h');
  assert.equal(formatting.workloadDuration(0), '0m');
  assert.equal(formatting.capacityUsage(50, 0), null);
  assert.equal(formatting.capacityUsage(240, 120), 200);
});
test('ordinary workload remains while unavailable personalized values stay null', () => {
  const { c } = fixture();
  c.capacityMinutes.set(60);
  c.estimatedMinutes.set(61);
  c.actualMinutes.set(20);
  assert.equal(c.forecast(), null);
  assert.equal(c.estimateOver(), true);
  assert.equal(c.actual(), 20);
  assert.equal(c.forecastOver(), false);
});
test('authoritative forecasts below, equal and above estimates remain visible', () => {
  const { c } = fixture();
  for (const forecastMinutes of [0, 30, 60, 120]) {
    c.loaded.set({
      capacityMinutes: 60,
      estimatedMinutes: 60,
      actualMinutes: 20,
      forecastMinutes,
      warnings: forecastMinutes > 60 ? ['FORECAST_OVER_CAPACITY'] : [],
    });
    assert.equal(c.forecast(), forecastMinutes);
    assert.equal(c.forecastOver(), forecastMinutes > 60);
  }
});
test('preview uses authoritative merged values with no additional HTTP request', () => {
  const { c, calls, effects } = fixture();
  c.fromPreview.set(true);
  c.weekId.set('2027-01-03');
  c.projection.set({
    estimatedMinutes: 230,
    actualMinutes: 80,
    capacityMinutes: 400,
    forecastMinutes: 460,
    warnings: ['FORECAST_OVER_CAPACITY'],
  });
  effects[0](() => {});
  assert.equal(c.forecast(), 460);
  assert.equal(c.estimated(), 230);
  assert.equal(c.actual(), 80);
  assert.equal(calls.length, 0);
});
test('replacing a week cancels stale reads; genuine failures retain ordinary values and allow retry', () => {
  const { c, calls, effects, streams } = fixture();
  c.weekId.set('2027-01-03');
  c.estimatedMinutes.set(60);
  let cleanup;
  effects[0]((fn) => (cleanup = fn));
  assert.equal(streams[0].observed, true);
  cleanup();
  assert.equal(streams[0].observed, false);
  c.weekId.set('2027-01-10');
  effects[0]((fn) => (cleanup = fn));
  streams[1].error(new Error('Synthetic'));
  assert.equal(c.estimated(), 60);
  assert.equal(c.forecast(), null);
  assert.equal(c.error(), 'Request failed.');
  c.reload();
  effects[0]((fn) => (cleanup = fn));
  streams[2].next({ plan: { forecastMinutes: 30 } });
  assert.equal(c.error(), '');
  assert.equal(c.forecast(), 30);
  assert.equal(calls.length, 3);
  cleanup();
});
test('chart ranges cover closed weeks and leap-year twelve-month ranges without altering calibration inputs', () => {
  const { canonicalWeek } = load('src/app/features/goals/goal.models.ts');
  const { workloadChartRange } = load('src/app/features/activity/workload-analysis.ts', {
    '@angular/core': { Component: () => (c) => c },
    '../goals/goal.models': { canonicalWeek },
  });
  assert.equal(workloadChartRange('2027-01-01', '3').from, '2026-12-06');
  assert.equal(workloadChartRange('2027-01-01', '3').to, '2026-12-20');
  for (const p of ['3', '6', '12', '12m']) {
    const r = workloadChartRange('2028-03-01', p);
    assert.ok(r.from < r.to);
    assert.ok((Date.parse(r.to) - Date.parse(r.from)) / 86400000 <= 366);
    assert.deepEqual(Object.keys(r), ['from', 'to']);
  }
});
