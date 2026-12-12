// Prepared only; verification is separately authorized. No real widget/provider.
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector, signal } = require('@angular/core');
const { HttpClient, HttpErrorResponse } = require('@angular/common/http');
const { of, Subject, throwError } = require('rxjs');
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
const { ChallengeConfiguration } = require('../../src/app/core/auth/challenge-config.ts');
const { SecurityChallenge } = require('../../src/app/shared/components/security-challenge.ts');
const { AuthPage } = require('../../src/app/features/auth/auth-page.ts');
const {
  AUTH_CSRF,
  AUTH_LOCAL_ERROR,
  authError,
  AuthFlowError,
} = require('../../src/app/core/auth/auth-session.ts');

test('public configuration is single-flight, CSRF-free and cached without private initialization', async (t) => {
  const gate = new Subject();
  let requests = 0;
  const injector = createEnvironmentInjector(
    [
      ChallengeConfiguration,
      {
        provide: HttpClient,
        useValue: {
          get(url, options) {
            requests++;
            assert.equal(url, '/api/auth/protection');
            assert.equal(options.context.get(AUTH_CSRF), 'none');
            assert.equal(options.context.get(AUTH_LOCAL_ERROR), true);
            return gate;
          },
        },
      },
    ],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  const config = injector.get(ChallengeConfiguration),
    a = config.load(),
    b = config.load();
  assert.equal(a, b);
  gate.next({ mode: 'required', siteKey: '1x00000000000000000000AA' });
  gate.complete();
  assert.equal((await a).mode, 'required');
  await config.load();
  assert.equal(requests, 1);
});
test('only an older backend 404 falls back; outages and invalid configuration fail closed', async (t) => {
  for (const status of [404, 429, 503, 0]) {
    const injector = createEnvironmentInjector(
      [
        ChallengeConfiguration,
        {
          provide: HttpClient,
          useValue: { get: () => throwError(() => new HttpErrorResponse({ status })) },
        },
      ],
      Injector.NULL,
    );
    t.after(() => injector.destroy());
    const load = injector.get(ChallengeConfiguration).load();
    if (status === 404) assert.equal((await load).mode, 'off');
    else await assert.rejects(load);
  }
  const injector = createEnvironmentInjector(
    [
      ChallengeConfiguration,
      { provide: HttpClient, useValue: { get: () => of({ mode: 'required', siteKey: null }) } },
    ],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  await assert.rejects(injector.get(ChallengeConfiguration).load());
});
test('widget expiry and recreation clear proof; stale callbacks cannot resurrect it', async (t) => {
  const previous = global.window;
  let options;
  const removed = [];
  global.window = { turnstile: { remove: (id) => removed.push(id) } };
  t.after(() => {
    if (previous === undefined) delete global.window;
    else global.window = previous;
  });
  const widget = Object.assign(Object.create(SecurityChallenge.prototype), {
    epoch: 0,
    token: signal('old'),
    state: signal('loading'),
    action: () => 'register',
    theme: { theme: () => 'dark' },
    destroy: { destroyed: false },
    widget: () => ({ nativeElement: {} }),
    config: {
      load: async () => ({ mode: 'required', siteKey: 'public-only' }),
      api: async () => ({
        render: (_element, value) => {
          options = value;
          return 'widget-id';
        },
      }),
    },
  });
  await widget.reset();
  const old = options;
  assert.equal(options.action, 'register');
  assert.equal(options.theme, 'dark');
  assert.equal(options['response-field'], false);
  options.callback('fresh');
  assert.equal(widget.token(), 'fresh');
  options['expired-callback']();
  assert.equal(widget.token(), '');
  assert.equal(widget.state(), 'expired');
  await widget.reset();
  assert.deepEqual(removed, ['widget-id']);
  old.callback('stale');
  assert.equal(widget.token(), '');
  widget.destroy.destroyed = true;
  options.callback('after-destroy');
  assert.equal(widget.token(), '');
});
function page(screen) {
  const calls = [],
    widget = { canSubmit: () => false, token: () => '', reset: async () => calls.push('reset') };
  return Object.assign(Object.create(AuthPage.prototype), {
    calls,
    widget,
    screen,
    active: true,
    busy: signal(false),
    error: signal(''),
    success: signal(''),
    email: signal('synthetic@example.test'),
    name: signal('Synthetic'),
    password: signal('a long research passphrase'),
    confirmation: signal('a long research passphrase'),
    returnUrl: '/dashboard',
    formChallenge: () => widget,
    googleChallenge: () => widget,
    toasts: { show: () => {} },
    router: { navigateByUrl: async () => {} },
    auth: {
      login: async () => calls.push('login'),
      action: async (path, body) => calls.push({ path, body }),
      state: () => ({ kind: 'authenticated' }),
    },
  });
}
test('ordinary password login ignores unavailable challenge; protected actions require fresh proof without replay', async () => {
  const event = { preventDefault() {} },
    login = page('login');
  await login.submit(event);
  assert.deepEqual(login.calls, ['login']);
  const signup = page('register');
  await signup.submit(event);
  assert.deepEqual(signup.calls, ['reset']);
  assert.match(signup.error(), /security check/i);
  signup.calls.length = 0;
  signup.widget.canSubmit = () => true;
  signup.widget.token = () => 'single-use';
  await signup.submit(event);
  assert.equal(signup.calls.length, 2);
  assert.equal(signup.calls[0].body.challengeToken, 'single-use');
  const failed = page('forgot');
  failed.widget.canSubmit = () => true;
  failed.widget.token = () => 'single-use';
  let posts = 0;
  failed.auth.action = async () => {
    posts++;
    throw new HttpErrorResponse({ status: 503, error: { code: 'CHALLENGE_UNAVAILABLE' } });
  };
  await failed.submit(event);
  assert.equal(posts, 1);
  assert.deepEqual(failed.calls, ['reset']);
});
test('security capacity messages remain non-sensitive and do not instruct session sign-out', () => {
  assert.match(authError(new AuthFlowError('REGISTRATION_CAPACITY')), /midnight UTC/);
  assert.match(
    authError(new AuthFlowError('EMAIL_TEMPORARILY_UNAVAILABLE')),
    /fresh verification or recovery link/,
  );
});
