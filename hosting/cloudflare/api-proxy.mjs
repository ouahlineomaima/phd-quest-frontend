const REQUEST_HEADERS = [
  'accept',
  'content-type',
  'cookie',
  'origin',
  'sec-fetch-site',
  'sec-fetch-mode',
  'x-csrf-token',
  'x-phdq-auth',
  'x-phdq-presentation-tab',
  'if-match',
  'x-request-id',
];
const RESPONSE_HEADERS = [
  'content-type',
  'content-disposition',
  'strict-transport-security',
  'location',
  'retry-after',
  'etag',
  'x-request-id',
  'x-phdq-user',
  'x-phdq-session',
  'x-phdq-workspace',
];
function failure(status, code, message) {
  return Response.json(
    { statusCode: status, code, message },
    {
      status,
      headers: {
        'Cache-Control': 'no-store, private',
        'CDN-Cache-Control': 'no-store',
        'Cloudflare-CDN-Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(status === 503 ? { 'Retry-After': '10' } : {}),
      },
    },
  );
}

// Headers have a deadline; an admitted SSE body has no fixed lifetime. Abort the
// fetch before awaiting reader.cancel(), which can wait on a pending upstream read.
function streamTransport(request) {
  const controller = new AbortController();
  let reader,
    closed = false;
  const timer = setTimeout(() => stop(), 70000);
  const stop = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    request.signal.removeEventListener('abort', stop);
    controller.abort();
    void reader?.cancel().catch(() => {});
  };
  request.signal.addEventListener('abort', stop, { once: true });
  if (request.signal.aborted) stop();
  return {
    signal: controller.signal,
    headersReceived: () => clearTimeout(timer),
    stop,
    body(upstream) {
      reader = upstream.getReader();
      return new ReadableStream(
        {
          async pull(output) {
            try {
              const chunk = await reader.read();
              if (closed) return;
              if (chunk.done) {
                output.close();
                stop();
                return;
              }
              if (chunk.value.byteLength > 81920) throw new Error('Stream chunk exceeds bound.');
              output.enqueue(chunk.value);
            } catch (error) {
              if (closed) return;
              stop();
              output.error(error);
            }
          },
          cancel: stop,
        },
        { highWaterMark: 0 },
      );
    },
  };
}

// Only server-side bindings select the upstream. Preview hosts fail closed.
export async function proxyApi({ request, env }, send = fetch) {
  const incoming = new URL(request.url);
  if (
    env.PHDQ_DEPLOYMENT_ENV !== 'production' ||
    !/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.pages\.dev$/.test(env.PHDQ_PUBLIC_ORIGIN ?? '') ||
    !/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.onrender\.com$/.test(env.PHDQ_API_ORIGIN ?? '') ||
    !/^[a-f0-9]{64}$/.test(env.PHDQ_PROXY_SECRET ?? '') ||
    incoming.origin !== env.PHDQ_PUBLIC_ORIGIN
  )
    return failure(503, 'DEPLOYMENT_UNAVAILABLE', 'The API is not enabled for this deployment.');
  if (!/^\/api(?:\/|$)/.test(incoming.pathname) || /%(?:2f|5c|2e|25)|\\/i.test(incoming.pathname))
    return failure(400, 'INVALID_API_PATH', 'Invalid API path.');
  if (!['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'].includes(request.method))
    return failure(405, 'METHOD_NOT_ALLOWED', 'Unsupported API method.');
  const origin = request.headers.get('origin');
  if (
    (origin && origin !== incoming.origin) ||
    (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
      (origin !== incoming.origin || request.headers.get('sec-fetch-site') === 'cross-site'))
  )
    return failure(403, 'UNTRUSTED_ORIGIN', 'Use the application origin.');
  const clientIp = request.headers.get('cf-connecting-ip');
  if (!clientIp || clientIp.length > 45 || !/^[0-9a-f:.]+$/i.test(clientIp))
    return failure(403, 'UNTRUSTED_CLIENT', 'Trusted edge connection required.');
  const streaming = request.method === 'GET' && incoming.pathname === '/api/events/stream';
  const last = request.headers.get('last-event-id');
  if (
    streaming &&
    last !== null &&
    (last.length > 180 ||
      !/^v1\.[a-f0-9]{24}\.[a-f0-9]{24}\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:0|[1-9][0-9]{0,15})$/.test(
        last,
      ) ||
      !Number.isSafeInteger(Number(last.split('.').at(-1))))
  )
    return failure(400, 'EVENT_CURSOR_INVALID', 'Invalid event cursor.');
  const target = new URL(env.PHDQ_API_ORIGIN);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set('x-phdq-proxy-secret', env.PHDQ_PROXY_SECRET);
  headers.set('x-phdq-forwarded-proto', 'https');
  headers.set('x-phdq-forwarded-host', incoming.host);
  headers.set('x-phdq-client-ip', clientIp);
  if (streaming && last !== null) headers.set('last-event-id', last);
  const transport = streaming ? streamTransport(request) : null;
  let upstream;
  try {
    // Exactly one attempt. Never follow redirects with secrets or replay a mutation.
    upstream = await send(target.href, {
      method: request.method,
      headers,
      ...(!['GET', 'HEAD'].includes(request.method) ? { body: request.body, duplex: 'half' } : {}),
      redirect: 'manual',
      cache: 'no-store',
      cf: { cacheEverything: false },
      signal: transport?.signal ?? AbortSignal.timeout(70000),
    });
    transport?.headersReceived();
  } catch {
    transport?.stop();
    return failure(
      503,
      'SERVICE_WARMING',
      'The server may be waking up. Check the current state before retrying an action.',
    );
  }
  if (
    upstream.status >= 500 ||
    (upstream.headers.get('content-type')?.includes('text/html') &&
      incoming.pathname !== '/api/auth/google/callback')
  ) {
    transport?.stop();
    await upstream.body?.cancel();
    return failure(
      503,
      'SERVICE_WARMING',
      'The service is unavailable or waking up. Check the current state before retrying an action.',
    );
  }
  if (
    streaming &&
    upstream.status === 200 &&
    (!upstream.body ||
      !/^text\/event-stream(?:;|$)/i.test(upstream.headers.get('content-type') ?? ''))
  ) {
    transport.stop();
    await upstream.body?.cancel();
    return failure(502, 'INVALID_EVENT_STREAM', 'Invalid event stream response.');
  }
  const result = new Headers();
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) result.set(name, value);
  }
  if (result.has('location')) {
    let redirect;
    try {
      redirect = new URL(result.get('location'), target.origin);
    } catch {
      transport?.stop();
      return failure(502, 'INVALID_REDIRECT', 'Invalid API redirect.');
    }
    if (redirect.origin === target.origin)
      redirect = new URL(redirect.pathname + redirect.search + redirect.hash, incoming.origin);
    if (
      ![incoming.origin, 'https://accounts.google.com'].includes(redirect.origin) ||
      redirect.username ||
      redirect.password
    ) {
      transport?.stop();
      return failure(502, 'INVALID_REDIRECT', 'Invalid API redirect.');
    }
    result.set('location', redirect.href);
  }
  // Workers getAll(Set-Cookie) and Node getSetCookie preserve separate cookies,
  // including Expires dates with commas. Never split/join cookies on commas.
  const cookies = upstream.headers.getSetCookie?.() ?? upstream.headers.getAll('Set-Cookie');
  for (const cookie of cookies) {
    if (
      !/^__Host-phdq_auth_(?:session|browser|flow)=/.test(cookie) ||
      !/;\s*Secure(?:;|$)/i.test(cookie) ||
      !/;\s*HttpOnly(?:;|$)/i.test(cookie) ||
      !/;\s*Path=\/(?:;|$)/i.test(cookie) ||
      /;\s*Domain=/i.test(cookie)
    ) {
      transport?.stop();
      return failure(502, 'INVALID_COOKIE', 'Invalid API cookie configuration.');
    }
    result.append('set-cookie', cookie);
  }
  result.set('Cache-Control', 'no-store, private');
  result.set('CDN-Cache-Control', 'no-store');
  result.set('Cloudflare-CDN-Cache-Control', 'no-store');
  result.set('Vary', 'Cookie, Origin');
  result.set('Referrer-Policy', 'no-referrer');
  result.set('X-Content-Type-Options', 'nosniff');
  return new Response(transport && upstream.body ? transport.body(upstream.body) : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: result,
  });
}
/* global Headers, Response, AbortSignal, AbortController, ReadableStream */
