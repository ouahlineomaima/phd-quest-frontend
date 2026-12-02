const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { Miniflare, Response } = require('miniflare');
const { compatibilityDate } = require('workerd');

test('Pages proxy uses real Workers fetch/cache validation with an intercepted upstream', async (t) => {
  const bindings = {
    PHDQ_DEPLOYMENT_ENV: 'production',
    PHDQ_PUBLIC_ORIGIN: 'https://fixture.pages.dev',
    PHDQ_API_ORIGIN: 'https://fixture.onrender.com',
    PHDQ_PROXY_SECRET: randomBytes(32).toString('hex'),
  };
  const calls = [];
  const source = fs.readFileSync(path.resolve('hosting/cloudflare/api-proxy.mjs'), 'utf8');
  const runtime = new Miniflare({
    host: '127.0.0.1',
    port: 0,
    // Use the pinned workerd binary's supported date, without a silent fallback.
    // no-store cache validation is enabled in this actual Workers runtime.
    compatibilityDate,
    modules: [
      {
        type: 'ESModule',
        path: path.resolve('test/production/worker-fixture.mjs'),
        contents: `${source}
        export default {
          async fetch(request, env) {
            if (new URL(request.url).pathname === '/__test/cache-conflict') {
              try {
                await fetch(env.PHDQ_API_ORIGIN + '/api/health', {
                  cache: 'no-store', cf: { cacheTtl: 0, cacheEverything: false },
                });
                return Response.json({ rejected: false });
              } catch (error) {
                return Response.json({ rejected: true, name: error.name });
              }
            }
            return proxyApi({ request, env });
          }
        };`,
      },
    ],
    bindings,
    // No public network or real API is called. Workers still executes fetch
    // and validates its cf options before this Node-side upstream interceptor.
    outboundService: async (request) => {
      calls.push({
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: await request.text(),
      });
      return Response.json(
        { status: 'ok', application: 'synthetic-auth' },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    },
  });
  t.after(() => runtime.dispose());
  const headers = { 'cf-connecting-ip': '192.0.2.1' };

  await t.test(
    'negative control: conflicting cache options fail before the upstream is called',
    async () => {
      const response = await runtime.dispatchFetch(
        bindings.PHDQ_PUBLIC_ORIGIN + '/__test/cache-conflict',
      );
      assert.deepEqual(await response.json(), { rejected: true, name: 'TypeError' });
      assert.equal(calls.length, 0);
    },
  );

  await t.test('actual proxy health request succeeds and remains uncacheable', async () => {
    const response = await runtime.dispatchFetch(bindings.PHDQ_PUBLIC_ORIGIN + '/api/health', {
      headers,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok', application: 'synthetic-auth' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, bindings.PHDQ_API_ORIGIN + '/api/health');
    assert.equal(calls[0].headers.get('x-phdq-proxy-secret'), bindings.PHDQ_PROXY_SECRET);
    assert.equal(calls[0].headers.get('x-phdq-forwarded-proto'), 'https');
    assert.equal(calls[0].headers.get('x-phdq-forwarded-host'), 'fixture.pages.dev');
    assert.equal(calls[0].headers.get('x-phdq-client-ip'), '192.0.2.1');
    assert.equal(response.headers.get('Cache-Control'), 'no-store, private');
    assert.equal(response.headers.get('CDN-Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Cloudflare-CDN-Cache-Control'), 'no-store');
  });

  await t.test(
    'JSON mutation reaches the intercepted upstream once with its original security headers',
    async () => {
      const before = calls.length;
      const body = JSON.stringify({ fixture: true });
      const response = await runtime.dispatchFetch(bindings.PHDQ_PUBLIC_ORIGIN + '/api/auth/flow', {
        method: 'POST',
        body,
        headers: {
          ...headers,
          origin: bindings.PHDQ_PUBLIC_ORIGIN,
          'content-type': 'application/json',
          'x-phdq-auth': '1',
          'x-csrf-token': 'synthetic-csrf',
        },
      });
      assert.equal(response.status, 200);
      await response.text();
      assert.equal(calls.length, before + 1);
      const call = calls.at(-1);
      assert.equal(call.method, 'POST');
      assert.equal(call.body, body);
      assert.equal(call.headers.get('origin'), bindings.PHDQ_PUBLIC_ORIGIN);
      assert.equal(call.headers.get('x-csrf-token'), 'synthetic-csrf');
      assert.equal(call.headers.get('x-phdq-auth'), '1');
    },
  );

  await t.test('preview hosts remain blocked before any upstream request', async () => {
    const before = calls.length;
    const response = await runtime.dispatchFetch('https://preview.fixture.pages.dev/api/health', {
      headers,
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'DEPLOYMENT_UNAVAILABLE');
    assert.equal(calls.length, before);
  });
});
