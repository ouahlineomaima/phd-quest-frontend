const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector } = require('@angular/core');
const {
  HttpClient,
  HttpErrorResponse,
  HttpResponse,
  HttpHeaders,
} = require('@angular/common/http');
const { of, Subject, map, firstValueFrom, throwError } = require('rxjs');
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
const { AuthSession } = require('../../src/app/core/auth/auth-session.ts');
const { SyncRecovery, SyncDeferred } = require('../../src/app/core/services/sync-recovery.ts');
const { ResearchApi } = require('../../src/app/core/services/research-api.ts');
const { PresentationContext } = require('../../src/app/core/services/presentation-context.ts');

test('workload reads share one request and respect heavy-read cooldown without blocking identity', async (t) => {
  const calls = [],
    gate = new Subject();
  const injector = createEnvironmentInjector(
    [
      ResearchApi,
      SyncRecovery,
      PresentationContext,
      {
        provide: HttpClient,
        useValue: {
          get: (url) => {
            calls.push(url);
            return gate;
          },
        },
      },
    ],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  const api = injector.get(ResearchApi),
    recovery = injector.get(SyncRecovery);
  const query = { date: '2027-01-10', capacityMinutes: 0 };
  const first = firstValueFrom(api.workload(query)),
    second = firstValueFrom(api.workload(query));
  assert.deepEqual(calls, ['/api/weekly-plans/workload?date=2027-01-10&capacityMinutes=0']);
  const result = { estimation: { factor: null } };
  gate.next(result);
  assert.equal(await first, result);
  assert.equal(await second, result);
  recovery.failed(
    new HttpErrorResponse({
      status: 429,
      error: {
        details: {
          retryAfterSeconds: 300,
          rateLimitScope: 'heavy_read',
          limitedBy: 'account',
        },
      },
    }),
    recovery.scopes(calls[0], false),
  );
  assert.ok(recovery.delay(recovery.scopes(calls[0], false)) > 290000);
  assert.equal(recovery.delay(['identity', 'read', 'write']), 0);
});
function fixture(t) {
  const calls = [],
    gate = new Subject();
  let hold = false;
  const user = { id: 'synthetic', displayName: 'Demo' },
    workspace = { id: 'workspace', name: 'Demo' },
    init = { state: 'empty', canInitialize: false };
  const http = {
    get(url, options) {
      calls.push(url);
      const value = url.endsWith('/me')
        ? { user }
        : url.endsWith('/current')
          ? workspace
          : url.endsWith('/initialization')
            ? init
            : { csrfToken: 'stable' };
      const stream = hold && url.endsWith('/csrf') ? gate : of(value);
      return stream.pipe(
        map((body) =>
          options?.observe === 'response'
            ? new HttpResponse({
                body,
                headers: new HttpHeaders({
                  'X-PhDQ-User': user.id,
                  'X-PhDQ-Session': 'session',
                  'X-PhDQ-Workspace': workspace.id,
                }),
              })
            : body,
        ),
      );
    },
  };
  const injector = createEnvironmentInjector(
    [AuthSession, SyncRecovery, { provide: HttpClient, useValue: http }],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  return {
    auth: injector.get(AuthSession),
    recovery: injector.get(SyncRecovery),
    calls,
    gate,
    hold(value = true) {
      hold = value;
    },
  };
}
test('overlapping session probes are single-flight; cached token remains stable', async (t) => {
  const f = fixture(t);
  await f.auth.bootstrap();
  assert.equal(f.auth.csrf('session'), 'stable');
  f.auth.lastProbeAt = 0;
  f.hold();
  const before = f.calls.length;
  const probes = Array.from({ length: 4 }, () => f.auth.checkSession());
  assert.equal(f.calls.length - before, 1);
  f.gate.next({ csrfToken: 'stable' });
  f.gate.complete();
  await Promise.all(probes);
  assert.equal(f.auth.state().kind, 'authenticated');
  assert.equal(f.auth.csrf('session'), 'stable');
});
test('social action cooldowns preserve unrelated research writes, reads and identity checks', async (t) => {
  const f = fixture(t);
  f.recovery.failed(
    new HttpErrorResponse({
      status: 429,
      error: {
        details: {
          retryAfterSeconds: 3000,
          rateLimitScope: 'social_request',
          limitedBy: 'account',
        },
      },
    }),
    ['write', 'social_request'],
  );
  assert.ok(f.recovery.delay(f.recovery.scopes('/api/friends/requests', true)) > 2990000);
  assert.equal(f.recovery.delay(['read', 'identity', 'write']), 0);
  assert.equal(f.recovery.delay(f.recovery.scopes('/api/competitions/id/invitations', true)), 0);
  assert.equal(f.recovery.delay(f.recovery.scopes('/api/friends/id/accept', true)), 0);
});

test('scoped cooldown honors header/body and does not block identity or replay work', async (t) => {
  const f = fixture(t);
  await f.auth.bootstrap();
  const error = new HttpErrorResponse({
    status: 429,
    headers: new HttpHeaders({ 'Retry-After': '7' }),
    error: { details: { retryAfterSeconds: 5, rateLimitScope: 'read', limitedBy: 'account' } },
  });
  f.recovery.failed(error, ['read']);
  assert.ok(f.recovery.delay(['read']) > 6000);
  assert.equal(f.recovery.delay(['identity']), 0);
  let sent = 0;
  await assert.rejects(
    f.recovery.run('blocked', ['read'], async () => ++sent),
    SyncDeferred,
  );
  assert.equal(sent, 0);
  assert.equal(f.auth.state().kind, 'authenticated');
  f.recovery.reset();
  assert.equal(f.recovery.delay(['read']), 0);
});
test('network backoff grows with jitter and success resets it; stale failures cannot poison a new context', async (t) => {
  const f = fixture(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  f.recovery.failed(new HttpErrorResponse({ status: 0 }), ['read']);
  assert.ok(f.recovery.delay(['read']) >= 1600 && f.recovery.delay(['read']) <= 2400);
  now += 2500;
  f.recovery.failed(new HttpErrorResponse({ status: 503 }), ['identity']);
  assert.ok(f.recovery.delay(['read']) >= 3200 && f.recovery.delay(['read']) <= 4800);
  now += 5000;
  await f.recovery.run('success', ['read'], async () => true);
  assert.equal(f.recovery.delay(['read']), 0);
  let reject;
  const pending = f.recovery.run(
    'late',
    ['read'],
    () =>
      new Promise((_resolve, no) => {
        reject = no;
      }),
  );
  f.recovery.reset();
  reject(
    new HttpErrorResponse({
      status: 429,
      error: { details: { retryAfterSeconds: 60, rateLimitScope: 'read' } },
    }),
  );
  await assert.rejects(pending);
  assert.equal(f.recovery.delay(['read']), 0);
});
test('pending session probe cannot restore data or tokens after logout/context invalidation', async (t) => {
  const f = fixture(t);
  await f.auth.bootstrap();
  f.auth.lastProbeAt = 0;
  f.hold();
  const pending = f.auth.checkSession();
  f.auth.invalidate();
  f.gate.next({ csrfToken: 'old-context' });
  f.gate.complete();
  await pending;
  assert.equal(f.auth.state().kind, 'unauthenticated');
  assert.equal(f.auth.csrf('session'), null);
});

test('cooldown queues one equivalent GET, resumes automatically and cancels private reads on reset', async (t) => {
  const f = fixture(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const block = () =>
    f.recovery.failed(
      new HttpErrorResponse({
        status: 429,
        error: { details: { retryAfterSeconds: 2, rateLimitScope: 'read' } },
      }),
      ['read'],
    );
  block();
  let sent = 0;
  const read = f.recovery.read('same', ['read'], () => {
    sent++;
    return of('authoritative');
  });
  const pending = Promise.all([firstValueFrom(read), firstValueFrom(read)]);
  assert.equal(sent, 0);
  now += 3000;
  f.recovery.resumed.next();
  assert.deepEqual(await pending, ['authoritative', 'authoritative']);
  assert.equal(sent, 1);
  block();
  const cancelled = firstValueFrom(
    f.recovery.read('cancelled', ['read'], () => {
      sent++;
      return of('private');
    }),
  );
  f.recovery.reset();
  await assert.rejects(cancelled, { name: 'EmptyError' });
  assert.equal(sent, 1);
});

test('equivalent forced bootstrap coalesces but an external account event cancels the obsolete context', async (t) => {
  const f = fixture(t);
  await f.auth.bootstrap();
  f.hold();
  const start = f.calls.filter((x) => x.endsWith('/me')).length;
  const first = f.auth.bootstrap(true),
    second = f.auth.bootstrap(true);
  for (let i = 0; i < 12; i++) await Promise.resolve();
  assert.equal(f.calls.filter((x) => x.endsWith('/me')).length, start + 1);
  f.hold(false);
  await f.auth.externalSettled();
  await Promise.all([first, second]);
  f.gate.next({ csrfToken: 'obsolete' });
  f.gate.complete();
  assert.equal(f.auth.state().kind, 'authenticated');
  assert.equal(f.auth.csrf('session'), 'stable');
  assert.equal(f.calls.filter((x) => x.endsWith('/me')).length, start + 2);
});

test('authorization failures are never retried even if another request establishes a cooldown', async (t) => {
  const f = fixture(t);
  let sent = 0;
  const read = f.recovery.read('denied', ['read'], () => {
    sent++;
    f.recovery.failed(
      new HttpErrorResponse({
        status: 429,
        error: { details: { retryAfterSeconds: 10, rateLimitScope: 'read' } },
      }),
      ['read'],
    );
    return throwError(() => new HttpErrorResponse({ status: 401 }));
  });
  await assert.rejects(firstValueFrom(read), (e) => e.status === 401);
  assert.equal(sent, 1);
});

test('hidden background reads wait for visibility without sending a request', async (t) => {
  const f = fixture(t),
    previous = globalThis.document;
  const document = Object.assign(new globalThis.EventTarget(), { visibilityState: 'hidden' });
  globalThis.document = document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  let sent = 0;
  const pending = firstValueFrom(
    f.recovery.read('midnight-summary', ['read'], () => {
      sent++;
      return of('fresh');
    }),
  );
  assert.equal(sent, 0);
  document.visibilityState = 'visible';
  document.dispatchEvent(new globalThis.Event('visibilitychange'));
  assert.equal(await pending, 'fresh');
  assert.equal(sent, 1);
});
