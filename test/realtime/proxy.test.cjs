/* global Request, Response, ReadableStream */
const test = require('node:test'),
  assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const env = {
  PHDQ_DEPLOYMENT_ENV: 'production',
  PHDQ_PUBLIC_ORIGIN: 'https://fixture.pages.dev',
  PHDQ_API_ORIGIN: 'https://fixture.onrender.com',
  PHDQ_PROXY_SECRET: randomBytes(32).toString('hex'),
};
const cursor =
  'v1.' + 'a'.repeat(24) + '.' + 'b'.repeat(24) + '.11111111-1111-4111-8111-111111111111.3';
const request = (value, path = '/api/events/stream') =>
  new Request(env.PHDQ_PUBLIC_ORIGIN + path, {
    headers: { 'cf-connecting-ip': '192.0.2.1', ...(value ? { 'last-event-id': value } : {}) },
  });
test('SSE cursor validation is fail-closed and forwarding is endpoint-specific', async () => {
  const { proxyApi } = await import('../../hosting/cloudflare/api-proxy.mjs');
  let calls = 0;
  const bad = await proxyApi({ request: request('bad'), env }, () => {
    calls++;
  });
  assert.equal(bad.status, 400);
  assert.equal(calls, 0);
  const good = await proxyApi({ request: request(cursor), env }, async (_url, options) => {
    assert.equal(options.headers.get('last-event-id'), cursor);
    return new Response(': hi\n\n', { headers: { 'content-type': 'text/event-stream' } });
  });
  await good.text();
  const rest = await proxyApi(
    { request: request(cursor, '/api/health'), env },
    async (_url, options) => {
      assert.equal(options.headers.get('last-event-id'), null);
      return Response.json({ status: 'ok' });
    },
  );
  assert.equal(rest.status, 200);
});
test('header deadline is cleared without retaining a fixed streaming lifetime', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { proxyApi } = await import('../../hosting/cloudflare/api-proxy.mjs');
  let signal;
  const result = await proxyApi({ request: request(), env }, async (_url, options) => {
    signal = options.signal;
    return new Response(new ReadableStream({ start() {} }), {
      headers: { 'content-type': 'text/event-stream' },
    });
  });
  t.mock.timers.tick(75001);
  assert.equal(signal.aborted, false);
  await result.body.cancel();
  assert.equal(signal.aborted, true);
});
test('reader cancel aborts upstream before awaiting cancellation of pending reads', async () => {
  const { proxyApi } = await import('../../hosting/cloudflare/api-proxy.mjs');
  const order = [];
  const result = await proxyApi({ request: request(), env }, async (_url, options) => {
    options.signal.addEventListener('abort', () => order.push('abort'));
    return new Response(
      new ReadableStream({
        pull() {
          return new Promise(() => {});
        },
        cancel() {
          order.push('cancel');
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    );
  });
  const reader = result.body.getReader();
  const read = reader.read();
  await Promise.resolve();
  await reader.cancel();
  await read;
  assert.deepEqual(order, ['abort', 'cancel']);
});
test('oversized streaming chunks and wrong content types are rejected without buffering full bodies', async () => {
  const { proxyApi } = await import('../../hosting/cloudflare/api-proxy.mjs');
  let signal;
  const result = await proxyApi({ request: request(), env }, async (_url, options) => {
    signal = options.signal;
    return new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(81921));
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    );
  });
  await assert.rejects(result.body.getReader().read());
  assert.equal(signal.aborted, true);
  const wrong = await proxyApi({ request: request(), env }, async () =>
    Response.json({ wrong: true }),
  );
  assert.equal(wrong.status, 502);
});
