const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const {
  createEnvironmentInjector,
  Injector,
  runInInjectionContext,
  signal,
} = require('@angular/core');
const { HttpClient, HttpRequest, HttpResponse, HttpHeaders } = require('@angular/common/http');
const { Subject, of, firstValueFrom } = require('rxjs');
const root = path.resolve(__dirname, '../../src');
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
const load = (file) => require(path.join(root, file));
const { AuthSession, PRIVATE_GENERATION, StaleAuthentication } = load(
  'app/core/auth/auth-session.ts',
);
const { ResearchScope, PRIVATE_RESEARCH_PROVIDERS, privateCallbackActive } = load(
  'app/core/auth/research-scope.ts',
);
const { ToastService } = load('app/core/services/toast.service.ts');
const { SyncRecovery } = load('app/core/services/sync-recovery.ts');
const { PlanningApi } = load('app/features/weekly-plan/services/planning-api.ts');
const { TaskCardDetailsState } = load('app/features/weekly-plan/components/plan-task.ts');
const stateFor = (name) => ({
  kind: 'authenticated',
  user: { id: name },
  workspace: { id: 'workspace-' + name },
  sessionId: 'session-' + name,
  methods: ['password'],
  initialization: { state: 'empty' },
});
function fixture(t) {
  const generation = signal(1),
    state = signal(stateFor('a')),
    ended = new Subject(),
    researchChanged = new Subject();
  let bootstrap = 0;
  const auth = {
    generation,
    state,
    ended$: ended,
    researchChanged,
    notifyResearchChange: () => researchChanged.next(),
    bootstrap: async () => {
      bootstrap++;
      generation.update((n) => n + 1);
      state.set({ kind: 'bootstrapping' });
      ended.next();
    },
  };
  const messages = [];
  const rootToast = {
    show: (message) => messages.push(message),
    clear: () => {
      messages.length = 0;
    },
  };
  const client = { request: (request) => of(response({ url: request.url })) };
  const parent = createEnvironmentInjector(
    [
      { provide: AuthSession, useValue: auth },
      SyncRecovery,
      { provide: HttpClient, useValue: client },
      { provide: ToastService, useValue: rootToast },
    ],
    Injector.NULL,
  );
  const injector = createEnvironmentInjector(PRIVATE_RESEARCH_PROVIDERS, parent);
  const scope = injector.get(ResearchScope);
  t.after(() => {
    if (!injector.destroyed) injector.destroy();
    parent.destroy();
  });
  return {
    auth,
    generation,
    state,
    ended,
    researchChanged,
    messages,
    client,
    scope,
    injector,
    bootstrap: () => bootstrap,
  };
}
function response(body, owner = 'a') {
  return new HttpResponse({
    body,
    headers: new HttpHeaders({
      'X-PhDQ-Workspace': 'workspace-' + owner,
      'X-PhDQ-Session': 'session-' + owner,
    }),
  });
}
test('scoped HTTP binds the initiating generation and verifies authoritative response context', async (t) => {
  const f = fixture(t);
  let request;
  const value = await firstValueFrom(
    f.scope.handle(new HttpRequest('GET', '/api/goals'), {
      request: (r) => {
        request = r;
        return of(response(['owned-a']));
      },
    }),
  );
  assert.equal(request.context.get(PRIVATE_GENERATION), 1);
  assert.deepEqual(value.body, ['owned-a']);
});
test('ending A cancels its pending read before any late body can publish into B', async (t) => {
  const f = fixture(t),
    pending = new Subject(),
    seen = [];
  f.scope
    .handle(new HttpRequest('GET', '/api/goals'), { request: () => pending })
    .subscribe((value) => seen.push(value));
  f.generation.set(2);
  f.state.set(stateFor('b'));
  f.ended.next();
  pending.next(response(['late-a']));
  assert.equal(pending.observed, false);
  assert.deepEqual(seen, []);
});
test('retained A service cannot dispatch an old mutation after B authenticates', async (t) => {
  const f = fixture(t);
  let writes = 0;
  f.generation.set(2);
  f.state.set(stateFor('b'));
  await assert.rejects(
    firstValueFrom(
      f.scope.handle(new HttpRequest('POST', '/api/goals', { title: 'old-a' }), {
        request: () => {
          writes++;
          return of(response({}));
        },
      }),
    ),
    StaleAuthentication,
  );
  assert.equal(writes, 0);
});
test('same-cookie handover with a foreign response context forces revalidation without publishing', async (t) => {
  const f = fixture(t),
    seen = [];
  f.scope
    .handle(new HttpRequest('GET', '/api/goals'), {
      request: () => of(response(['b-secret'], 'b')),
    })
    .subscribe({ next: (v) => seen.push(v), error: () => {} });
  assert.deepEqual(seen, []);
  assert.equal(f.bootstrap(), 1);
  assert.equal(f.auth.state().kind, 'bootstrapping');
});
test('server preview proofs are preserved verbatim and become unusable after an intervening write', async (t) => {
  const f = fixture(t);
  let writes = 0;
  const client = {
    request: (r) => {
      if (r.url.endsWith('/preview')) return of(response({ digest: 'opaque-server-proof' }));
      writes++;
      assert.equal(r.body.digest, 'opaque-server-proof');
      return of(response({ saved: true }));
    },
  };
  await firstValueFrom(
    f.scope.handle(new HttpRequest('POST', '/api/weekly-plans/planning/preview', {}), client),
  );
  await firstValueFrom(
    f.scope.handle(
      new HttpRequest('POST', '/api/weekly-plans/planning/confirm', {
        digest: 'opaque-server-proof',
      }),
      client,
    ),
  );
  await assert.rejects(
    firstValueFrom(
      f.scope.handle(
        new HttpRequest('POST', '/api/weekly-plans/planning/confirm', {
          digest: 'opaque-server-proof',
        }),
        client,
      ),
    ),
    (error) => error.status === 409,
  );
  assert.equal(writes, 1);
});
test('a cross-tab research signal invalidates proofs without inventing a replacement digest', async (t) => {
  const f = fixture(t);
  await firstValueFrom(
    f.scope.handle(new HttpRequest('POST', '/api/backup/preview', {}), {
      request: () => of(response({ digest: 'signed-by-server' })),
    }),
  );
  f.researchChanged.next();
  let sent = false;
  await assert.rejects(
    firstValueFrom(
      f.scope.handle(
        new HttpRequest('POST', '/api/backup/import', { digest: 'signed-by-server' }),
        {
          request: () => {
            sent = true;
            return of(response({}));
          },
        },
      ),
    ),
    (error) => error.status === 409,
  );
  assert.equal(sent, false);
});
test('scope destruction clears root planning/task-card caches and private notifications', (t) => {
  const f = fixture(t),
    planning = f.injector.get(PlanningApi),
    details = f.injector.get(TaskCardDetailsState),
    toast = f.injector.get(ToastService);
  planning.lastSaved.set({ id: 'a-plan', weekId: 'a-week' });
  planning.details.set({ title: 'a-private-goal' });
  details.set('a-task', true);
  toast.show('a-private-title');
  assert.equal(f.messages.length, 1);
  f.injector.destroy();
  assert.equal(planning.lastSaved(), null);
  assert.equal(planning.details(), null);
  assert.equal(details.values().size, 0);
  assert.equal(f.messages.length, 0);
  toast.show('late-a-notification');
  assert.equal(f.messages.length, 0);
});
test('queued callbacks use the owning scope rather than a later current account', async (t) => {
  const f = fixture(t),
    active = runInInjectionContext(f.injector, () => privateCallbackActive());
  let published = false;
  globalThis.queueMicrotask(() => {
    if (active()) published = true;
  });
  f.generation.set(2);
  f.state.set(stateFor('b'));
  await Promise.resolve();
  assert.equal(published, false);
});
test('disposed HTTP clients remain unusable even if the same account generation is still current', async (t) => {
  const f = fixture(t),
    client = f.injector.get(HttpClient);
  f.injector.destroy();
  await assert.rejects(firstValueFrom(client.get('/api/goals')), StaleAuthentication);
});
