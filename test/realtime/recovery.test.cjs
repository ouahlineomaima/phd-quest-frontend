const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core');
const { HttpErrorResponse, HttpHeaders } = require('@angular/common/http');
Module._extensions['.ts'] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    file,
  );
const { SyncRecovery } = require('../../src/app/core/services/sync-recovery.ts');
test('real SyncRecovery shares event cooldown only with the same account/workspace scope', async (t) => {
  const injectors = Array.from({ length: 3 }, () =>
    createEnvironmentInjector([SyncRecovery], Injector.NULL),
  );
  t.after(() => injectors.forEach((i) => i.destroy()));
  const [a, b, c] = injectors.map((i) => i.get(SyncRecovery)),
    user = 'a'.repeat(24),
    key = 'events:' + user + ':' + 'b'.repeat(24);
  a.setContext(user);
  b.setContext(user);
  c.setContext('c'.repeat(24));
  a.failed(
    new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '70' }),
      error: { details: { rateLimitScope: key, limitedBy: 'account' } },
    }),
    [key],
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.ok(b.delay([key]) > 69000);
  assert.equal(c.delay([key]), 0);
  assert.equal(b.delay(['events:' + user + ':' + 'd'.repeat(24)]), 0);
  assert.equal(b.delay(['identity', 'read']), 0);
  b.reset();
  b.setContext('e'.repeat(24));
  assert.equal(b.delay([key]), 0);
});
