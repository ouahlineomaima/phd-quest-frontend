const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector, runInInjectionContext } = require('@angular/core');
const {
  HttpClient,
  HttpErrorResponse,
  HttpRequest,
  HttpContext,
  HttpResponse,
  HttpHeaders,
} = require('@angular/common/http');
const { Router } = require('@angular/router');
const { of, Subject, throwError, firstValueFrom, map } = require('rxjs');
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
const {
  AuthSession,
  AUTH_CSRF,
  AUTH_LOCAL_ERROR,
  PRIVATE_GENERATION,
  StaleAuthentication,
  authError,
} = load('app/core/auth/auth-session.ts');
const { safeReturnUrl, newPasswordProblem } = load('app/core/auth/auth.models.ts');
const { authInterceptor } = load('app/core/auth/auth.interceptor.ts');
const { authenticatedGuard, publicOnlyGuard } = load('app/core/auth/auth.guards.ts');
const { ToastService } = load('app/core/services/toast.service.ts');
const { SyncRecovery } = load('app/core/services/sync-recovery.ts');
const { PresentationContext } = load('app/core/services/presentation-context.ts');
const user = {
  id: 'synthetic',
  displayName: 'Researcher',
  email: 'research@example.test',
  status: 'active',
  emailVerifiedAt: '2026-11-30',
  timezone: 'Africa/Casablanca',
};
const workspace = { id: 'personal', name: 'Personal', type: 'PERSONAL', role: 'OWNER' };
const initialization = {
  state: 'not_requested',
  templateVersion: null,
  initializedAt: null,
  canInitialize: true,
};
const failure = (status, code = 'SAFE_ERROR') =>
  throwError(
    () => new HttpErrorResponse({ status, error: { code, message: 'private provider details' } }),
  );
function fixture(t, respond) {
  const calls = [],
    messages = [];
  const http = Object.fromEntries(
    ['get', 'post'].map((method) => [
      method,
      (url, body, options) => {
        calls.push({ method, url, body, options });
        const reply =
          respond?.(method, url, body, options) ??
          of(
            url.endsWith('/me')
              ? { user }
              : url.endsWith('/current')
                ? workspace
                : url.endsWith('/initialization')
                  ? initialization
                  : { csrfToken: 'synthetic-csrf' },
          );
        const settings = method === 'get' ? body : options;
        return reply.pipe(
          map((value) =>
            settings?.observe === 'response' && !(value instanceof HttpResponse)
              ? new HttpResponse({
                  body: value,
                  headers: new HttpHeaders({
                    'X-PhDQ-User': value?.user?.id ?? user.id,
                    'X-PhDQ-Session': 'session-synthetic',
                    'X-PhDQ-Workspace': workspace.id,
                  }),
                })
              : value,
          ),
        );
      },
    ]),
  );
  const router = { createUrlTree: (parts, extra) => ({ parts, ...extra }), parseUrl: (url) => url };
  const injector = createEnvironmentInjector(
    [
      { provide: HttpClient, useValue: http },
      AuthSession,
      SyncRecovery,
      PresentationContext,
      { provide: ToastService, useValue: { show: (message) => messages.push(message) } },
      { provide: Router, useValue: router },
    ],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  return { auth: injector.get(AuthSession), calls, messages, injector };
}
test('safe return navigation rejects external, encoded, backslash and control paths', () => {
  for (const value of [
    'https://evil.test',
    '//evil.test',
    '/\\evil',
    '/app%2f%2fevil',
    '/app/../login',
    '/dashboard',
    '/app\nX',
    'javascript:alert(1)',
  ]) {
    assert.equal(safeReturnUrl(value), '/app');
  }
  assert.equal(safeReturnUrl('/app/goals?view=active'), '/app/goals?view=active');
});
test('password UX keeps spaces and Unicode exact and never silently truncates', () => {
  const password = '  a doctoral passphrase 🧪  ';
  assert.equal(newPasswordProblem(password, password), null);
  assert.ok(newPasswordProblem(password, password.trim()));
  assert.ok(newPasswordProblem('short', 'short'));
  assert.ok(newPasswordProblem('a'.repeat(129), 'a'.repeat(129)));
  assert.ok(newPasswordProblem('a'.repeat(15) + '\ud800', 'a'.repeat(15) + '\ud800'));
});
test('bootstrap orders me, workspace and read-only initialization before CSRF', async (t) => {
  const { auth, calls } = fixture(t);
  await auth.bootstrap();
  assert.deepEqual(
    calls.map((c) => c.url),
    ['/api/auth/me', '/api/workspaces/current', '/api/research/initialization', '/api/auth/csrf'],
  );
  assert.ok(calls.every((c) => c.method === 'get'));
  assert.equal(auth.state().kind, 'authenticated');
  assert.equal(auth.csrf('session'), 'synthetic-csrf');
});
test('unknown bootstrap is coalesced for simultaneous guards', async (t) => {
  const pending = new Subject();
  const { auth, calls } = fixture(t, (_m, url) => (url.endsWith('/me') ? pending : undefined));
  const a = auth.bootstrap(),
    b = auth.bootstrap();
  assert.equal(calls.length, 1);
  pending.next({ user });
  pending.complete();
  await Promise.all([a, b]);
  assert.equal(auth.state().kind, 'authenticated');
});

test('private endpoint-local presentation cannot suppress revocation or permission enforcement; 429 preserves access', async (t) => {
  for (const [status, code, expected] of [
    [401, 'AUTH_REQUIRED', 'unauthenticated'],
    [403, 'WORKSPACE_PERMISSION_DENIED', 'workspace-denied'],
    [429, 'AUTH_RATE_LIMITED', 'authenticated'],
  ]) {
    const { auth, injector, messages } = fixture(t);
    await auth.bootstrap();
    const context = new HttpContext()
      .set(AUTH_LOCAL_ERROR, true)
      .set(PRIVATE_GENERATION, auth.generation());
    await assert.rejects(
      runInInjectionContext(injector, () =>
        firstValueFrom(
          authInterceptor(new HttpRequest('GET', '/api/goals', { context }), () =>
            failure(status, code),
          ),
        ),
      ),
    );
    assert.equal(auth.state().kind, expected);
    assert.equal(messages.length, 0);
  }
});
test('bootstrap 401 is unauthenticated; network and server errors remain recoverable', async (t) => {
  for (const status of [401, 0, 503]) {
    const { auth } = fixture(t, () => failure(status));
    await auth.bootstrap();
    assert.equal(auth.state().kind, status === 401 ? 'unauthenticated' : 'error');
  }
});
test('workspace denial retains verified identity without treating 403 as expiry', async (t) => {
  const { auth } = fixture(t, (_m, url) =>
    url.includes('/workspaces/') ? failure(403) : undefined,
  );
  await auth.bootstrap();
  assert.deepEqual(auth.state(), { kind: 'workspace-denied', user });
  assert.equal(auth.csrf('session'), 'synthetic-csrf');
});
test('late bootstrap cannot populate a new authentication generation', async (t) => {
  const old = new Subject();
  let first = true;
  const { auth } = fixture(t, (_m, url) => {
    if (url.endsWith('/me') && first) {
      first = false;
      return old;
    }
    return undefined;
  });
  const previous = auth.bootstrap();
  auth.invalidate();
  await auth.bootstrap(true);
  old.next({ user: { ...user, id: 'old-user' } });
  old.complete();
  await previous;
  assert.equal(auth.state().user.id, 'synthetic');
});
test('cancelled flow cannot start a late login or store its CSRF', async (t) => {
  const pending = new Subject();
  const { auth, calls } = fixture(t, () => pending);
  const login = auth.login('person@example.test', ' exact password ');
  auth.invalidate();
  pending.next({ csrfToken: 'old' });
  pending.complete();
  await assert.rejects(login, StaleAuthentication);
  assert.equal(calls.length, 1);
  assert.equal(auth.csrf('flow'), null);
});
test('login obtains fresh flow and sends original password before authoritative bootstrap', async (t) => {
  const { auth, calls } = fixture(t);
  const password = '  preserve every character 🧪  ';
  await auth.login('person@example.test', password);
  assert.equal(calls[0].url, '/api/auth/flow');
  assert.equal(calls[1].url, '/api/auth/login');
  assert.equal(calls[1].body.password, password);
  assert.equal(calls[1].options.context.get(AUTH_CSRF), 'flow');
  assert.equal(auth.state().kind, 'authenticated');
});
test('local credential failure stays local and sanitized rate errors reveal no server message', async (t) => {
  const { auth } = fixture(t, (_m, url) =>
    url.endsWith('/login') ? failure(401, 'INVALID_CREDENTIALS') : undefined,
  );
  await assert.rejects(auth.login('unknown@example.test', 'bad password'));
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.match(
    authError(new HttpErrorResponse({ status: 429, error: { message: 'private' } })),
    /wait/,
  );
  assert.doesNotMatch(
    authError(new HttpErrorResponse({ status: 503, error: { message: 'private' } })),
    /private/,
  );
});
test('reset and verification do not authenticate or initialize research', async (t) => {
  const { auth, calls } = fixture(t);
  const signals = [];
  const subscription = auth.announcements.subscribe((event) => signals.push(event));
  t.after(() => subscription.unsubscribe());
  await auth.action('password/reset', {
    token: 'synthetic',
    password: ' unchanged ',
    passwordConfirmation: ' unchanged ',
  });
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.deepEqual(signals, ['changing', 'changed']);
  assert.deepEqual(
    calls.map((c) => c.url),
    ['/api/auth/flow', '/api/auth/password/reset'],
  );
});
test('logout revokes once and an ambiguous failure remains recoverable without replay', async (t) => {
  let deny = false;
  const { auth, calls } = fixture(t, (_m, url) =>
    url.endsWith('/logout') && deny ? failure(403) : undefined,
  );
  await auth.bootstrap();
  deny = true;
  await assert.rejects(auth.logout());
  assert.equal(auth.state().kind, 'error');
  assert.equal(calls.filter((c) => c.url.endsWith('/logout')).length, 1);
  assert.equal(auth.csrf('session'), null);
  deny = false;
  await auth.logout();
  assert.equal(auth.state().kind, 'unauthenticated');
});
test('interceptor attaches same-origin mutation headers without affecting foreign requests', async (t) => {
  const { auth, injector } = fixture(t);
  await auth.bootstrap();
  let captured;
  await runInInjectionContext(injector, () =>
    firstValueFrom(
      authInterceptor(new HttpRequest('POST', '/api/auth/logout', {}), (request) => {
        captured = request;
        return of({});
      }),
    ),
  );
  assert.equal(captured.headers.get('X-PhDQ-Auth'), '1');
  assert.equal(captured.headers.get('X-CSRF-Token'), 'synthetic-csrf');
  assert.equal(captured.withCredentials, true);
  await runInInjectionContext(injector, () =>
    firstValueFrom(
      authInterceptor(new HttpRequest('POST', 'https://external.test/', {}), (request) => {
        captured = request;
        return of({});
      }),
    ),
  );
  assert.equal(captured.headers.has('X-PhDQ-Auth'), false);
});
test('interceptor respects endpoint-local errors and ignores stale-generation errors', async (t) => {
  const { auth, injector, messages } = fixture(t);
  await auth.bootstrap();
  await assert.rejects(
    runInInjectionContext(injector, () =>
      firstValueFrom(
        authInterceptor(
          new HttpRequest(
            'POST',
            '/api/auth/login',
            {},
            { context: new HttpContext().set(AUTH_LOCAL_ERROR, true) },
          ),
          () => failure(401),
        ),
      ),
    ),
  );
  assert.equal(auth.state().kind, 'authenticated');
  assert.equal(messages.length, 0);
  const pending = new Subject();
  const request = runInInjectionContext(injector, () =>
    firstValueFrom(authInterceptor(new HttpRequest('GET', '/api/health'), () => pending)),
  );
  auth.invalidate();
  await auth.bootstrap(true);
  pending.error(new HttpErrorResponse({ status: 401 }));
  await assert.rejects(request);
  assert.equal(auth.state().kind, 'authenticated');
});
test('interceptor keeps private session and permission enforcement with inline research errors', async (t) => {
  const { auth, injector, messages } = fixture(t);
  await auth.bootstrap();
  const invoke = (status, code) =>
    runInInjectionContext(injector, () =>
      firstValueFrom(
        authInterceptor(
          new HttpRequest(
            'POST',
            '/api/resources',
            {},
            {
              context: new HttpContext()
                .set(AUTH_LOCAL_ERROR, true)
                .set(PRIVATE_GENERATION, auth.generation()),
            },
          ),
          () => failure(status, code),
        ),
      ),
    );
  await assert.rejects(invoke(400, 'VALIDATION_ERROR'));
  assert.equal(auth.state().kind, 'authenticated');
  assert.equal(messages.length, 0);
  await assert.rejects(invoke(403, 'WORKSPACE_PERMISSION_DENIED'));
  assert.equal(auth.state().kind, 'workspace-denied');
  assert.equal(messages.length, 0);
  await auth.bootstrap(true);
  await assert.rejects(invoke(401, 'UNAUTHORIZED'));
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.equal(messages.length, 0);
});
test('protected and public guards use safe redirects and keep errors on the transition screen', async (t) => {
  const { auth, injector } = fixture(t, () => failure(401));
  await auth.bootstrap();
  const route = { queryParamMap: { get: () => '//evil.test' } };
  const denied = await runInInjectionContext(injector, () =>
    authenticatedGuard(route, { url: '/app/goals' }),
  );
  assert.deepEqual(denied, { parts: ['/login'], queryParams: { returnUrl: '/app/goals' } });
  assert.equal(await runInInjectionContext(injector, () => publicOnlyGuard(route, {})), true);
});
test('research routes require the private gate and never initialize automatically', () => {
  const routes = fs.readFileSync(path.join(root, 'app/app.routes.ts'), 'utf8');
  assert.match(routes, /authenticatedGuard/);
  assert.match(routes, /journeyGuard/);
  assert.match(routes, /research-gate/);
  const gate = fs.readFileSync(path.join(root, 'app/features/auth/research-gate.ts'), 'utf8');
  assert.match(gate, /kind === 'authenticated'/);
  assert.match(gate, /track generation/);
  const auth = fs.readFileSync(path.join(root, 'app/core/auth/auth-session.ts'), 'utf8');
  assert.doesNotMatch(auth, /post[^\n]*research\/initialization/);
  const proxy = require('../../proxy.auth.cjs');
  assert.equal(proxy['/api/**'].changeOrigin, false);
  const scripts = require('../../package.json').scripts;
  assert.equal(scripts.start, scripts['start:auth']);
  assert.match(scripts.start, /--host localhost --port 4200 --proxy-config proxy.auth.cjs/);
});

for (const mismatch of ['user', 'session', 'workspace', 'missing']) {
  test('bootstrap refuses incoherent ' + mismatch + ' response metadata', async (t) => {
    const { auth } = fixture(t, (method, url) => {
      if (url !== '/api/research/initialization') return;
      const headers = {
        'X-PhDQ-User': user.id,
        'X-PhDQ-Session': 'session-synthetic',
        'X-PhDQ-Workspace': workspace.id,
      };
      if (mismatch === 'missing') delete headers['X-PhDQ-Session'];
      else headers['X-PhDQ-' + mismatch] = 'another-context';
      return of(new HttpResponse({ body: initialization, headers: new HttpHeaders(headers) }));
    });
    await auth.bootstrap();
    assert.equal(auth.state().kind, 'error');
    assert.equal(auth.csrf('session'), null);
  });
}

test('authenticated public-only guards reject unsafe destinations and retain protected transition access', async (t) => {
  const { auth, injector } = fixture(t);
  await auth.bootstrap();
  const route = { queryParamMap: { get: () => '//evil.example' } };
  assert.equal(await runInInjectionContext(injector, () => publicOnlyGuard(route, {})), '/app');
  assert.equal(
    await runInInjectionContext(injector, () => authenticatedGuard(route, { url: '/app' })),
    true,
  );
});

test('central errors distinguish CSRF, workspace denial and expired sessions without replay', async (t) => {
  const { auth, injector } = fixture(t);
  await auth.bootstrap();
  for (const [status, code, state] of [
    [403, 'CSRF_REQUIRED', 'authenticated'],
    [403, 'WORKSPACE_ACCESS_DENIED', 'workspace-denied'],
    [401, 'AUTH_REQUIRED', 'unauthenticated'],
  ]) {
    await assert.rejects(
      runInInjectionContext(injector, () =>
        firstValueFrom(
          authInterceptor(new HttpRequest('GET', '/api/workspaces/current'), () =>
            failure(status, code),
          ),
        ),
      ),
    );
    assert.equal(auth.state().kind, state);
  }
});

test('visibility check recovers a bootstrap whose cooldown expired while the tab was away', async (t) => {
  let unavailable = true,
    now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { auth, calls } = fixture(t, (_method, url) =>
    url.endsWith('/me') && unavailable ? failure(429, 'AUTH_RATE_LIMITED') : undefined,
  );
  await auth.bootstrap();
  assert.equal(auth.state().kind, 'error');
  unavailable = false;
  now += 61000;
  await auth.checkSession();
  assert.equal(auth.state().kind, 'authenticated');
  assert.equal(calls.filter((c) => c.url.endsWith('/me')).length, 2);
});

test('success freshness bounds successive return probes without extending the server session', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { auth, calls } = fixture(t);
  await auth.bootstrap();
  const generation = auth.generation();
  for (let i = 0; i < 59; i++) {
    now += 1000;
    await Promise.all(Array.from({ length: 4 }, () => auth.checkSession()));
  }
  assert.equal(calls.filter((c) => c.url.endsWith('/csrf')).length, 1);
  now += 1000;
  await Promise.all(Array.from({ length: 4 }, () => auth.checkSession()));
  assert.equal(calls.filter((c) => c.url.endsWith('/csrf')).length, 2);
  assert.equal(auth.generation(), generation);
  assert.equal(auth.state().kind, 'authenticated');
  assert.ok(calls.every((c) => c.method === 'get'));
});

test('limited background identity probes retain access, honor cooldown and recover without bootstrap', async (t) => {
  let now = Date.now(),
    limited = false;
  t.mock.method(Date, 'now', () => now);
  const { auth, calls } = fixture(t, (_method, url) =>
    limited && url.endsWith('/csrf')
      ? throwError(
          () =>
            new HttpErrorResponse({
              status: 429,
              headers: new HttpHeaders({ 'Retry-After': '60' }),
              error: {
                code: 'AUTH_RATE_LIMITED',
                details: {
                  retryAfterSeconds: 60,
                  rateLimitScope: 'identity',
                  limitedBy: 'account',
                },
              },
            }),
        )
      : undefined,
  );
  await auth.bootstrap();
  const generation = auth.generation();
  now += 60000;
  limited = true;
  await auth.checkSession();
  const count = calls.length;
  for (let i = 0; i < 20; i++) {
    now += 1000;
    await auth.checkSession();
  }
  assert.equal(calls.length, count);
  assert.equal(auth.state().kind, 'authenticated');
  assert.equal(auth.generation(), generation);
  assert.equal(auth.csrf('session'), 'synthetic-csrf');
  limited = false;
  now += 41000;
  await auth.checkSession();
  assert.equal(calls.filter((c) => c.url.endsWith('/me')).length, 1);
  assert.equal(calls.filter((c) => c.url.endsWith('/csrf')).length, 3);
  assert.equal(auth.state().kind, 'authenticated');
});

test('a due return probe still detects revoked or expired sessions and clears private context', async (t) => {
  let now = Date.now(),
    expired = false;
  t.mock.method(Date, 'now', () => now);
  const { auth } = fixture(t, (_method, url) =>
    expired && url.endsWith('/csrf') ? failure(401, 'AUTH_REQUIRED') : undefined,
  );
  await auth.bootstrap();
  expired = true;
  now += 60000;
  await auth.checkSession();
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.equal(auth.csrf('session'), null);
});

test('explicit account-change suspension bypasses probe freshness and confirms a new context', async (t) => {
  const { auth, calls } = fixture(t);
  await auth.bootstrap();
  const generation = auth.generation();
  auth.suspend();
  assert.equal(auth.csrf('session'), null);
  assert.notEqual(auth.state().kind, 'authenticated');
  await auth.bootstrap(true);
  assert.ok(auth.generation() > generation);
  assert.equal(calls.filter((c) => c.url.endsWith('/me')).length, 2);
  assert.equal(auth.state().kind, 'authenticated');
});
test('challenge logout teardown permits navigation without weakening active draft guards', async (t) => {
  const { auth, injector } = fixture(t);
  const { challengeLeaveGuard } = load('app/core/auth/auth.guards.ts');
  await auth.bootstrap();
  assert.equal(
    runInInjectionContext(injector, () => challengeLeaveGuard({ canLeave: () => false })),
    false,
  );
  assert.equal(
    runInInjectionContext(injector, () => challengeLeaveGuard({ canLeave: () => true })),
    true,
  );
  await auth.logout();
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.equal(
    runInInjectionContext(injector, () => challengeLeaveGuard(null)),
    true,
  );
  assert.equal(
    runInInjectionContext(injector, () =>
      challengeLeaveGuard({
        canLeave: () => {
          throw Error('destroyed view');
        },
      }),
    ),
    true,
  );
});
test('logout cancels an in-flight session probe and a late response cannot restore the account', async (t) => {
  const pending = new Subject();
  let delay = false;
  const { auth } = fixture(t, (_m, url) => (url.endsWith('/csrf') && delay ? pending : undefined));
  await auth.bootstrap();
  auth.lastProbeAt = 0;
  delay = true;
  const probe = auth.checkSession();
  await auth.logout();
  pending.next({ csrfToken: 'late' });
  pending.complete();
  await probe;
  assert.equal(auth.state().kind, 'unauthenticated');
  assert.equal(auth.csrf('session'), null);
});
