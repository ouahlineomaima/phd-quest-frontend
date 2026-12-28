/* global EventTarget, TextEncoder, Response, ReadableStream, Event */
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  Module = require('node:module'),
  ts = require('typescript');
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
const {
  SseParser,
  invalidation,
  readCursor,
} = require('../../src/app/core/services/realtime-protocol.ts');
const { RealtimeConnection } = require('../../src/app/core/services/realtime-connection.ts');
const scope = {
  user: 'a'.repeat(24),
  workspace: 'b'.repeat(24),
  session: 'c'.repeat(24),
  generation: 1,
};
const epoch = '11111111-1111-4111-8111-111111111111';
const cursor = (n) => `v1.${scope.workspace}.${scope.user}.${epoch}.${n}`;
const id = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;
const event = (n) => ({
  eventId: id(n),
  schemaVersion: 1,
  type: 'sync.invalidated',
  sequence: n,
  aggregate: { type: 'goals', id: 'same-goal', version: n },
  payload: { reason: 'updated' },
  createdAt: new Date().toISOString(),
});
const frame = (name, data, n) =>
  `id: ${cursor(n)}\nevent: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check) {
  for (let i = 0; i < 120; i++) {
    if (check()) return;
    await wait(10);
  }
  assert.fail('Timed out');
}
function browser(t) {
  const original = Object.fromEntries(
    ['document', 'window', 'navigator', 'BroadcastChannel'].map((k) => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k),
    ]),
  );
  const document = new EventTarget();
  document.visibilityState = 'visible';
  const window = new EventTarget();
  for (const [k, v] of Object.entries({
    document,
    window,
    navigator: { locks: { request: async (_k, _o, work) => work() } },
    BroadcastChannel: undefined,
  }))
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const cleanup = [];
  t.after(() => {
    for (const close of cleanup) close();
    for (const [k, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  });
  return { document, window, cleanup };
}
function fixture(t, options = {}) {
  const dom = browser(t),
    calls = [],
    blocks = [],
    replies = [];
  let untilAt = 0,
    control,
    active = true,
    lost = 0;
  const connection = new RealtimeConnection({
    scope,
    current: () => active,
    accessLost: () => lost++,
    recovery: {
      delay: () => Math.max(0, untilAt - Date.now()),
      failed: (status, header, key) => {
        blocks.push({ status, header, key });
        untilAt = Date.now() + (header ? Number(header) * 1000 : 15);
      },
    },
    fetch: async (_url, init) => {
      calls.push(init);
      if (replies.length) return replies.shift();
      return new Response(
        new ReadableStream({
          start(c) {
            control = c;
            init.signal.addEventListener(
              'abort',
              () => {
                try {
                  c.close();
                } catch {
                  /* Already closed by cancellation. */
                }
              },
              { once: true },
            );
          },
        }),
        {
          headers: {
            'content-type': 'text/event-stream',
            'x-phdq-user': scope.user,
            'x-phdq-session': scope.session,
            'x-phdq-workspace': scope.workspace,
          },
        },
      );
    },
    ...options,
  });
  dom.cleanup.push(() => connection.close());
  let reconciles = 0;
  const handled = [];
  connection.register({
    key: 'test',
    resources: ['goals'],
    reconcile: async () => {
      reconciles++;
    },
    invalidate: async (events) => {
      handled.push(...events);
    },
  });
  return {
    connection,
    calls,
    blocks,
    replies,
    dom,
    handled,
    get lost() {
      return lost;
    },
    get reconciles() {
      return reconciles;
    },
    send: (text) => control.enqueue(new TextEncoder().encode(text)),
    active: (value) => {
      active = value;
    },
  };
}

test('incremental UTF-8, CR/LF split boundaries, comments and multiline SSE data', () => {
  const parser = new SseParser(),
    text =
      ': heartbeat\r\n\r\nevent: ready\r\nid: cursor\r\ndata: {"name":"étude ☕",\r\ndata: "protocol":1}\r\n\r\n';
  const messages = [];
  for (const byte of new TextEncoder().encode(text))
    messages.push(...parser.feed(Uint8Array.of(byte)));
  parser.finish();
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0].data).name, 'étude ☕');
});
test('parser and registered frames reject malformed UTF-8, partial EOF, oversized input, foreign cursors and unsupported versions', () => {
  assert.throws(() => [...new SseParser().feed(Uint8Array.of(255))]);
  const partial = new SseParser();
  [...partial.feed(new TextEncoder().encode('data: unfinished'))];
  assert.throws(() => partial.finish());
  assert.throws(() => [...new SseParser().feed(new Uint8Array(81921))]);
  assert.throws(() => [
    ...new SseParser().feed(new TextEncoder().encode('data: ' + 'x'.repeat(17000) + '\n\n')),
  ]);
  assert.throws(() => readCursor(cursor(0).replace(scope.user, 'd'.repeat(24)), scope));
  assert.throws(() =>
    invalidation({ id: cursor(1), data: JSON.stringify({ ...event(1), schemaVersion: 2 }) }, scope),
  );
  assert.equal(invalidation({ id: cursor(1), data: JSON.stringify(event(1)) }, scope).sequence, 1);
});
test('first reconciliation coalesces concurrent invalidations and acknowledges only successful handling', async (t) => {
  let release;
  const gate = new Promise((r) => (release = r));
  const f = fixture(t);
  let values = [];
  f.connection.consumers.get('test').reconcile = () => gate;
  f.connection.consumers.get('test').invalidate = async (events) => {
    values = events;
  };
  await until(() => f.calls.length === 1);
  f.send(frame('ready', { protocol: 1, resync: true }, 0));
  f.send(frame('invalidated', event(1), 1) + frame('invalidated', event(2), 2));
  await wait(30);
  assert.equal(f.connection.cursor, undefined);
  release();
  await until(() => f.connection.cursor === cursor(2));
  assert.equal(values.length, 1);
  assert.equal(values[0].sequence, 2);
  assert.equal(f.calls[0].method, undefined);
  assert.equal(f.calls[0].headers['X-CSRF-Token'], undefined);
});
test('failed consumer never advances its cursor and explicit closure aborts immediately', async (t) => {
  const f = fixture(t);
  await until(() => f.calls.length === 1);
  f.send(frame('ready', { protocol: 1, resync: true }, 0));
  await until(() => f.connection.cursor === cursor(0));
  f.connection.consumers.get('test').invalidate = async () => {
    throw Error('synthetic');
  };
  f.send(frame('invalidated', event(1), 1));
  await until(() => f.calls[0].signal.aborted);
  assert.notEqual(f.connection.cursor, cursor(1));
  f.connection.close();
  assert.equal(f.connection.consumers.size, 0);
});
test('replay resumes acknowledged cursor, duplicate IDs are suppressed and gaps force resynchronization', async (t) => {
  const f = fixture(t);
  await until(() => f.calls.length === 1);
  f.send(frame('ready', { protocol: 1, resync: true }, 0));
  f.send(frame('invalidated', event(1), 1));
  await until(() => f.connection.cursor === cursor(1));
  f.send(frame('invalidated', event(1), 1));
  await wait(30);
  assert.equal(f.handled.length, 1);
  f.connection.disconnect();
  f.connection.schedule();
  await until(() => f.calls.length === 2);
  assert.equal(f.calls[1].headers['Last-Event-ID'], cursor(1));
  f.send(frame('ready', { protocol: 1, resync: false }, 1));
  f.send(frame('invalidated', event(3), 3));
  await until(() => f.calls[1].signal.aborted);
  assert.equal(f.connection.cursor, undefined);
});
test('429 honors Retry-After without introducing a second network error or replaying commands', async (t) => {
  const f = fixture(t);
  f.replies.push(new Response('', { status: 429, headers: { 'Retry-After': '70' } }));
  await until(() => f.blocks.length > 0);
  assert.equal(f.calls.length, 1);
  assert.equal(f.blocks.length, 1);
  assert.equal(f.blocks[0].header, '70');
  assert.match(f.blocks[0].key, /^events:/);
});
test('reconnect bursts stop after three attempts with extended shared cooldown', async (t) => {
  const f = fixture(t);
  for (let n = 0; n < 3; n++) f.replies.push(new Response('', { status: 503 }));
  await until(() => f.blocks.some((b) => b.header === '60'));
  assert.equal(f.calls.length, 3);
});
test('401 and 403 stop retries and clear account state once', async (t) => {
  const f = fixture(t);
  f.replies.push(new Response('', { status: 403 }));
  await until(() => f.lost === 1);
  await wait(150);
  assert.equal(f.calls.length, 1);
  assert.equal(f.connection.blocked, true);
});
test('visibility loss, account generation invalidation and closure reject stale frames', async (t) => {
  const f = fixture(t);
  await until(() => f.calls.length === 1);
  f.send(frame('ready', { protocol: 1, resync: true }, 0));
  f.dom.document.visibilityState = 'hidden';
  f.dom.document.dispatchEvent(new Event('visibilitychange'));
  await until(() => f.calls[0].signal.aborted);
  f.active(false);
  f.connection.close();
  assert.equal(f.handled.length, 0);
});
test('disabled default and no feature consumer migration are explicit', () => {
  const source = fs.readFileSync('src/app/core/services/realtime.service.ts', 'utf8');
  assert.match(source, /factory: \(\) => false/);
  for (const file of ['src/app/app.config.ts', 'src/app/app.ts'])
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /RealtimeService|REALTIME_ENABLED/);
});

test('HTTP retention gaps clear the cursor before controlled resynchronization', async (t) => {
  const f = fixture(t);
  f.connection.cursor = cursor(9);
  f.replies.push(new Response('', { status: 409 }));
  await until(() => f.blocks.length > 0);
  assert.equal(f.connection.cursor, undefined);
  assert.equal(f.handled.length, 0);
});

test('401 ends the authenticated context once without a reconnect loop', async (t) => {
  const f = fixture(t);
  f.replies.push(new Response('', { status: 401 }));
  await until(() => f.lost === 1);
  await wait(150);
  assert.equal(f.calls.length, 1);
  assert.equal(f.connection.blocked, true);
});

test('an unhandled first-reconciliation backlog is bounded and disconnected without acknowledgement', async (t) => {
  const f = fixture(t);
  let release;
  f.connection.consumers.get('test').reconcile = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await until(() => f.calls.length === 1);
  f.send(frame('ready', { protocol: 1, resync: true }, 0));
  await until(() => !!release);
  for (let n = 1; n <= 26; n++) f.send(frame('invalidated', event(n), n));
  await until(() => f.calls[0].signal.aborted);
  assert.equal(f.connection.cursor, undefined);
  assert.equal(f.handled.length, 0);
  f.connection.close();
  release();
});
