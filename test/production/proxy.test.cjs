const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const load = () => import('../../hosting/cloudflare/api-proxy.mjs');
const env = {
  PHDQ_DEPLOYMENT_ENV: 'production',
  PHDQ_PUBLIC_ORIGIN: 'https://fixture.pages.dev',
  PHDQ_API_ORIGIN: 'https://fixture.onrender.com',
  PHDQ_PROXY_SECRET: randomBytes(32).toString('hex'),
};
const request = (path = '/api/auth/me', init = {}) =>
  new Request(env.PHDQ_PUBLIC_ORIGIN + path, {
    ...init,
    headers: { 'cf-connecting-ip': '192.0.2.1', ...init.headers },
  });
test('proxy pins upstream and preserves cookies, CSRF/origin, identity and concurrency headers', async () => {
  const { proxyApi } = await load();
  let calls = 0;
  const req = request('/api/goals/fixture?target=https://attacker.invalid', {
    method: 'PATCH',
    headers: {
      origin: env.PHDQ_PUBLIC_ORIGIN,
      'x-csrf-token': 'fixture-csrf',
      'x-phdq-auth': '1',
      'content-type': 'application/json',
      'if-match': '7',
      cookie: '__Host-phdq_auth_session=fixture',
      'x-forwarded-for': 'forged',
      'x-phdq-client-ip': 'forged',
      'x-phdq-proxy-secret': 'forged',
    },
    body: '{"title":"Fixture"}',
  });
  const response = await proxyApi({ request: req, env }, async (url, options) => {
    calls++;
    assert.equal(new URL(url).origin, env.PHDQ_API_ORIGIN);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.get('origin'), env.PHDQ_PUBLIC_ORIGIN);
    assert.equal(options.headers.get('x-csrf-token'), 'fixture-csrf');
    assert.equal(options.headers.get('if-match'), '7');
    assert.equal(options.headers.get('cookie'), '__Host-phdq_auth_session=fixture');
    assert.equal(options.headers.get('x-phdq-client-ip'), '192.0.2.1');
    assert.equal(options.headers.get('x-forwarded-for'), null);
    assert.equal(options.headers.get('x-phdq-proxy-secret'), env.PHDQ_PROXY_SECRET);
    const headers = new Headers({
      'x-phdq-user': 'synthetic-user',
      'x-phdq-session': 'synthetic-session',
      'x-phdq-workspace': 'synthetic-workspace',
      'content-disposition': 'attachment; filename="fixture-backup.json"',
      'strict-transport-security': 'max-age=31536000',
      etag: '8',
    });
    for (const name of ['session', 'flow'])
      headers.append(
        'set-cookie',
        `__Host-phdq_auth_${name}=fixture; Path=/; Secure; HttpOnly; SameSite=Lax; Expires=Wed, 02 Dec 2026 22:00:00 GMT`,
      );
    return Response.json({ ok: true }, { headers });
  });
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.getSetCookie().length, 2);
  assert.equal(response.headers.get('x-phdq-workspace'), 'synthetic-workspace');
  assert.equal(
    response.headers.get('content-disposition'),
    'attachment; filename="fixture-backup.json"',
  );
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.equal(response.headers.get('cache-control'), 'no-store, private');
  assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store');
});
test('preview/missing production configuration, arbitrary upstreams and encoded paths fail without fetching', async () => {
  const { proxyApi } = await load();
  let calls = 0;
  const send = () => {
    calls++;
    throw Error('Should not fetch');
  };
  for (const change of [
    { PHDQ_DEPLOYMENT_ENV: 'preview' },
    { PHDQ_PROXY_SECRET: '' },
    { PHDQ_API_ORIGIN: 'http://localhost:3000' },
    { PHDQ_API_ORIGIN: 'https://fixture.onrender.com@attacker.invalid' },
    { PHDQ_API_ORIGIN: 'https://fixture.onrender.com/api' },
  ])
    assert.equal(
      (await proxyApi({ request: request(), env: { ...env, ...change } }, send)).status,
      503,
    );
  assert.equal(
    (
      await proxyApi(
        { request: new Request('https://preview.fixture.pages.dev/api/auth/me'), env },
        send,
      )
    ).status,
    503,
  );
  assert.equal((await proxyApi({ request: request('/api/%2fother'), env }, send)).status, 400);
  assert.equal(calls, 0);
});
test('untrusted origins and missing edge identity are rejected; OAuth GET callback may have no Origin', async () => {
  const { proxyApi } = await load();
  let calls = 0;
  const send = async () => {
    calls++;
    return Response.json({});
  };
  assert.equal(
    (
      await proxyApi(
        {
          request: request('/api/auth/flow', {
            method: 'POST',
            headers: { origin: 'https://attacker.invalid' },
          }),
          env,
        },
        send,
      )
    ).status,
    403,
  );
  assert.equal(
    (await proxyApi({ request: request('/api/auth/flow', { method: 'POST' }), env }, send)).status,
    403,
  );
  assert.equal(
    (await proxyApi({ request: new Request(env.PHDQ_PUBLIC_ORIGIN + '/api/auth/me'), env }, send))
      .status,
    403,
  );
  assert.equal(
    (
      await proxyApi(
        { request: request('/api/auth/google/callback?code=fixture&state=fixture'), env },
        send,
      )
    ).status,
    200,
  );
  assert.equal(calls, 1);
});
test('manual redirects keep secrets at pinned backend and rewrite Render callback URLs', async () => {
  const { proxyApi } = await load();
  for (const [location, status, expected] of [
    [env.PHDQ_API_ORIGIN + '/auth/complete', 302, env.PHDQ_PUBLIC_ORIGIN + '/auth/complete'],
    [
      'https://accounts.google.com/o/oauth2/v2/auth?state=fixture',
      302,
      'https://accounts.google.com/o/oauth2/v2/auth?state=fixture',
    ],
    ['https://attacker.invalid/', 502, null],
  ]) {
    const result = await proxyApi(
      { request: request(), env },
      async () => new Response(null, { status: 302, headers: { location } }),
    );
    assert.equal(result.status, status);
    assert.equal(result.headers.get('location'), expected);
  }
});
test('network failure and cold-start HTML return actionable no-store errors and never replay POST', async () => {
  const { proxyApi } = await load();
  for (const kind of ['network', 'html', '503']) {
    let calls = 0;
    const result = await proxyApi(
      {
        request: request('/api/auth/flow', {
          method: 'POST',
          headers: { origin: env.PHDQ_PUBLIC_ORIGIN },
          body: '{}',
        }),
        env,
      },
      async () => {
        calls++;
        if (kind === 'network') throw Error('Fixture');
        return new Response('Starting', {
          status: kind === '503' ? 503 : 200,
          headers: { 'content-type': 'text/html' },
        });
      },
    );
    assert.equal(calls, 1);
    assert.equal(result.status, 503);
    assert.equal(result.headers.get('retry-after'), '10');
    assert.equal((await result.json()).code, 'SERVICE_WARMING');
  }
});
test('proxy refuses insecure or domain-scoped authentication cookies', async () => {
  const { proxyApi } = await load();
  for (const cookie of [
    'phdq_auth_session=fixture; Path=/; HttpOnly',
    '__Host-phdq_auth_session=fixture; Path=/; HttpOnly; Secure; Domain=fixture.pages.dev',
  ])
    assert.equal(
      (
        await proxyApi({ request: request(), env }, async () =>
          Response.json({}, { headers: { 'set-cookie': cookie } }),
        )
      ).status,
      502,
    );
});
test('Pages functions, SPA fallback and proxy-only routing are packaged independently of Angular', () => {
  assert.deepEqual(JSON.parse(fs.readFileSync('public/_routes.json', 'utf8')), {
    version: 1,
    include: ['/api', '/api/*'],
    exclude: [],
  });
  assert.equal(fs.readFileSync('public/_redirects', 'utf8').trim(), '/* /index.html 200');
  for (const file of ['functions/api/index.js', 'functions/api/[[path]].js'])
    assert.match(fs.readFileSync(file, 'utf8'), /proxyApi/);
  assert.match(fs.readFileSync('wrangler.toml', 'utf8'), /dist\/phd-quest\/browser/);
  const auth = fs.readFileSync('src/app/core/auth/auth-session.ts', 'utf8'),
    research = fs.readFileSync('src/app/core/services/research-api.ts', 'utf8');
  for (const text of [auth, research]) {
    assert.match(text, /timeout\(API_WAIT_MS\)/);
    assert.doesNotMatch(text, /\bretry(?:When)?\(/);
  }
});
/* global Request, Response, Headers */
