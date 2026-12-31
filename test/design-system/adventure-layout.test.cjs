const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
const file = path.resolve('src/app/features/roadmap/adventure-layout.ts'),
  compiled = new Module(file, module);
const enumFile = path.resolve('src/app/shared/models/domain.enums.ts'),
  enums = new Module(enumFile, module);
enums._compile(
  ts.transpileModule(fs.readFileSync(enumFile, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  enumFile,
);
compiled.require = (request) => {
  assert.equal(request, '../../shared/models/domain.enums');
  return enums.exports;
};
compiled._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  file,
);
const { adventureLayout, markerStatus } = compiled.exports;
const make = (counts) => {
  let level = 0;
  return counts.map((count, index) => ({
    id: 'island-' + index,
    title: index === 2 ? 'Very long year title '.repeat(8) : 'Year ' + index,
    number: index === 0 ? null : index,
    style: ['preparation', 'watchtower', 'observatory', 'temple', 'fortress'][index % 5],
    levels: Array.from({ length: count }, () => ({
      id: 'level-' + level,
      levelNumber: level,
      displayNumber: level++,
      title: 'Long level title',
      status: level === 1 ? 'completed' : level === 2 ? 'current' : 'locked',
    })),
  }));
};
test('dynamic islands remain bounded with stable progression and cross-year paths', () => {
  for (const counts of [
    [1],
    [1, 0, 1],
    [1, 4, 4, 4],
    [1, 2, 0, 8, 3, 1],
    [1, 200],
    [1, ...Array(20).fill(10)],
  ])
    for (const width of [280, 390, 768, 1140, 1600]) {
      const groups = make(counts),
        copy = JSON.stringify(groups),
        layout = adventureLayout(groups, width),
        points = layout.points;
      assert.equal(JSON.stringify(groups), copy);
      assert.equal(
        points.length,
        counts.reduce((a, b) => a + b, 0),
      );
      assert.equal(layout.paths.length, Math.max(0, points.length - 1));
      assert.deepEqual(
        points.map((p) => p.level.id),
        groups.flatMap((g) => g.levels.map((l) => l.id)),
      );
      for (const scene of layout.scenes) {
        assert.ok(scene.x >= 0 && scene.x + scene.width <= layout.width);
        assert.ok(scene.y + scene.height <= layout.height);
        assert.ok(scene.banner.x >= 0 && scene.banner.x + scene.banner.width <= scene.width);
        assert.ok(scene.banner.y >= 0);
        const firstRow = scene.points.filter((p) => p.y === scene.points[0]?.y);
        for (let i = 1; i < firstRow.length; i++)
          assert.ok(
            scene.reversed ? firstRow[i].x < firstRow[i - 1].x : firstRow[i].x > firstRow[i - 1].x,
          );
        assert.equal(
          scene.reversed,
          layout.columns > 1 &&
            Math.floor(groups.findIndex((g) => g.id === scene.id) / layout.columns) % 2 === 1,
        );
        for (const point of scene.points)
          assert.ok(
            scene.banner.y + scene.banner.height + 24 <= point.y,
            'integrated sign must stay clear of marker targets',
          );
      }
      assert.ok(layout.defense.x >= 0 && layout.defense.x + layout.defense.width <= layout.width);
      assert.ok(layout.defense.y + layout.defense.height <= layout.height);
      const finalScene = layout.scenes.at(-1);
      assert.ok(!finalScene || layout.defense.y >= finalScene.y - 48);
      assert.equal(typeof layout.defensePath, points.length ? 'string' : 'object');
      for (const p of points)
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 24 && p.x <= width - 24);
      for (let i = 0; i < points.length; i++)
        for (let j = i + 1; j < points.length; j++)
          assert.ok(
            Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) >= 48,
            'touch targets must not overlap',
          );
      layout.paths.forEach((p, i) => {
        assert.equal(p.from, points[i].level.id);
        assert.equal(p.to, points[i + 1].level.id);
        assert.doesNotMatch(p.d, /[LHQV]/, 'connecting trails must have curved joins');
        const numbers = p.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
        assert.ok(
          Math.abs(numbers.at(-2) - points[i + 1].x) < 0.02 &&
            Math.abs(numbers.at(-1) - points[i + 1].y) < 0.02,
          'trail ends at the next logical level',
        );
      });
      if (layout.defensePath) assert.doesNotMatch(layout.defensePath, /[LHQV]/);
    }
});
test('appearances share layout and logical ordering with style-specific painted trail anchors', () => {
  const groups = make([1, 3, 0, 8, 2]);
  for (const width of [390, 768, 1140]) {
    const game = adventureLayout(groups, width, 'fantasy-game'),
      anime = adventureLayout(groups, width, 'anime-adventure');
    assert.deepEqual(game.scenes, anime.scenes);
    assert.deepEqual(game.points, anime.points);
    assert.deepEqual(game.defense, anime.defense);
    if (width === 390) assert.ok(game.scenes.every((s) => !s.reversed));
  }
});
test('progression state and revalidation remain distinct from presentational deadlines', () => {
  assert.equal(markerStatus({ status: 'completed' }), 'Completed');
  assert.equal(
    markerStatus({ status: 'completed', needsRevalidation: true }),
    'Needs revalidation',
  );
  assert.equal(markerStatus({ status: 'current' }), 'Current level');
  assert.equal(markerStatus({ status: 'locked' }), 'Locked');
  const source = fs.readFileSync('src/app/features/roadmap/level-marker.ts', 'utf8');
  assert.match(source, /deadline = input<MarkerDeadline>\('none'\)/);
  assert.match(source, /data-deadline/);
  assert.match(source, /aria-label/);
  assert.doesNotMatch(source, /Open level/);
});
test('summit is permanent and decorative across empty, reordered and completed journeys', () => {
  for (const groups of [[], make([1]), make([1, 0, 0]), make([1, 3, 2]).reverse()]) {
    const layout = adventureLayout(groups, 390);
    assert.equal(layout.defense.style, 'defense');
    assert.equal(layout.scenes.length, groups.length);
    assert.equal(layout.points.length, groups.flatMap((g) => g.levels).length);
    const completed = adventureLayout(
      groups.map((g) => ({ ...g, levels: g.levels.map((l) => ({ ...l, status: 'completed' })) })),
      390,
    );
    assert.deepEqual(completed.defense, layout.defense);
    assert.equal(completed.defensePath, layout.defensePath);
  }
});
