const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const file = require('node:path').resolve('src/app/shared/components/popover-position.ts');
const compiled = new Module(file);
compiled._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  file,
);
const { popoverPosition } = compiled.exports;
test('popover aligns to the trigger and flips above when space below is insufficient', () => {
  const panel = { width: 280, height: 220 },
    viewport = { width: 1440, height: 900 };
  assert.deepEqual(
    popoverPosition({ left: 400, right: 500, top: 24, bottom: 64 }, panel, viewport),
    { left: 220, top: 72 },
  );
  assert.deepEqual(
    popoverPosition({ left: 400, right: 500, top: 800, bottom: 840 }, panel, viewport),
    { left: 220, top: 572 },
  );
});
test('popover remains within the mobile and short-viewport edges', () => {
  assert.deepEqual(
    popoverPosition(
      { left: 0, right: 44, top: 8, bottom: 52 },
      { width: 280, height: 220 },
      { width: 320, height: 400 },
    ),
    { left: 8, top: 60 },
  );
  assert.deepEqual(
    popoverPosition(
      { left: 300, right: 344, top: 8, bottom: 52 },
      { width: 280, height: 284 },
      { width: 320, height: 300 },
    ),
    { left: 32, top: 8 },
  );
});
