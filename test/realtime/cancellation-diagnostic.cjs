// Bounded loopback diagnostic; no application, authentication, database or hosted access.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { Miniflare, Log, LogLevel } = require('miniflare');
const { compatibilityDate } = require('workerd');
const { assertRuntime } = require('../../scripts/runtime.cjs');
assertRuntime();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const cases = new Map();
  const traces = [];
  const trace = (id, stage) => traces.push({ id, stage, at: Date.now() });
  const upstream = http.createServer((req, res) => {
    const id = req.headers['x-request-id'];
    const state = cases.get(id);
    if (!state || req.url !== '/synthetic') {
      res.writeHead(404);
      res.end();
      return;
    }
    state.response = res;
    trace(id, 'socket.upstream.accepted');
    req.on('aborted', () => trace(id, 'socket.request.aborted'));
    req.socket.on('close', () => trace(id, 'socket.tcp.closed'));
    res.on('close', () => {
      state.closedAt = Date.now();
      trace(id, 'socket.response.closed');
    });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, private',
    });
    res.write(': synthetic\n\n'); // Deliberately quiet afterwards: no artificial keep-alive.
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const target = 'http://127.0.0.1:' + upstream.address().port + '/synthetic';
  const env = {
    PHDQ_DEPLOYMENT_ENV: 'production',
    PHDQ_PUBLIC_ORIGIN: 'https://fixture.pages.dev',
    PHDQ_API_ORIGIN: 'https://fixture.onrender.com',
    PHDQ_PROXY_SECRET: randomBytes(32).toString('hex'),
  };
  let source = fs.readFileSync(
    path.resolve(__dirname, '../../hosting/cloudflare/api-proxy.mjs'),
    'utf8',
  );
  const replace = (needle, value) => {
    if (!source.includes(needle))
      throw Error('Diagnostic instrumentation no longer matches source.');
    source = source.replace(needle, value);
  };
  replace(
    'function streamTransport(request) {',
    `function streamTransport(request) {
    const note = stage => console.log('CANCEL_TRACE '+JSON.stringify({id:request.headers.get('x-request-id'),stage,at:Date.now()}));`,
  );
  replace('controller.abort();', `note('wrapped.upstream.controller.abort'); controller.abort();`);
  replace(
    'void reader?.cancel().catch(() => {});',
    `if(reader){note('wrapped.upstream.reader.cancel');void reader.cancel().then(()=>note('wrapped.upstream.reader.cancelled'),()=>note('wrapped.upstream.reader.cancel.error'));}`,
  );
  replace('cancel: stop,', `cancel() { note('wrapped.downstream.cancel'); stop(); },`);
  const runtime = new Miniflare({
    rootPath: path.resolve(__dirname, '../..'),
    modulesRoot: path.resolve(__dirname, '../..'),
    host: '127.0.0.1',
    port: 0,
    compatibilityDate,
    compatibilityFlags: ['enable_request_signal'],
    unsafeDirectSockets: [{ host: '127.0.0.1', port: 0 }],
    bindings: env,
    log: new (class extends Log {
      constructor() {
        super(LogLevel.INFO);
      }
      log(message) {
        const start = message.indexOf('CANCEL_TRACE ');
        if (start < 0) return;
        try {
          traces.push(JSON.parse(message.slice(start + 13)));
        } catch {
          /* Non-trace runtime output. */
        }
      }
    })(),
    handleRuntimeStdio(stdout, stderr) {
      for (const stream of [stdout, stderr]) {
        let pending = '';
        stream.setEncoding('utf8');
        stream.on('data', (text) => {
          pending += text;
          for (;;) {
            const end = pending.indexOf('\n');
            if (end < 0) break;
            const line = pending.slice(0, end);
            pending = pending.slice(end + 1);
            const start = line.indexOf('CANCEL_TRACE ');
            if (start >= 0) {
              try {
                traces.push(JSON.parse(line.slice(start + 13)));
              } catch {
                /* Non-JSON runtime log. */
              }
            }
          }
          if (pending.length > 16384) pending = '';
        });
      }
    },
    modules: [
      {
        type: 'ESModule',
        path: path.join(__dirname, 'cancellation.fixture.mjs'),
        contents:
          source +
          `
      export default {async fetch(original,env,ctx){
        const id=original.headers.get('x-request-id');
        const note=stage=>console.log('CANCEL_TRACE '+JSON.stringify({id,stage,at:Date.now()}));
        note('worker.incoming');
        original.signal.addEventListener('abort',()=>note('worker.incoming.signal'));
        if(new URL(original.url).pathname.startsWith('/native')){
          const controller=new AbortController();
          original.signal.addEventListener('abort',()=>{note('native.upstream.controller.abort');controller.abort();});
          const result=await fetch(${JSON.stringify(target)},{headers:{'x-request-id':id},signal:controller.signal});
          note('native.upstream.headers');
          return result;
        }
        const input=new AbortController();original.signal.addEventListener('abort',()=>input.abort());
        if(new URL(original.url).pathname==='/wrapped-forced')ctx.waitUntil(new Promise(resolve=>setTimeout(()=>{note('control.incoming.abort');input.abort();resolve();},250)));
        const request={url:env.PHDQ_PUBLIC_ORIGIN+'/api/events/stream',method:'GET',headers:original.headers,signal:input.signal};
        return proxyApi({request,env},(url,options)=>{
          if(new URL(url).origin!==env.PHDQ_API_ORIGIN)throw Error('Pinned origin mismatch');
          options.signal.addEventListener('abort',()=>note('wrapped.fetch.signal'));
          return fetch(${JSON.stringify(target)},options);
        });
      }};
    `,
      },
    ],
  });
  const results = [];
  try {
    const direct = await runtime.unsafeGetDirectURL();
    const boundary = process.argv.includes('--boundary');
    const matrix = process.argv.includes('--control')
      ? [['wrapped-forced', 'worker-abort']]
      : boundary
        ? [
            ['native', 'socket'],
            ['wrapped', 'reader'],
            ['native', 'abort'],
          ]
        : ['native', 'wrapped'].flatMap((route) =>
            ['reader', 'abort'].map((mode) => [route, mode]),
          );
    for (const [route, mode] of matrix) {
      const id = route + '-' + mode,
        state = {};
      cases.set(id, state);
      const controller = new globalThis.AbortController();
      let reader, client;
      if (mode === 'socket') {
        await new Promise((resolve, reject) => {
          client = http.get(
            new URL('/' + route, direct),
            { headers: { 'x-request-id': id } },
            (response) => {
              response.once('data', resolve);
              response.on('error', () => {});
            },
          );
          client.once('error', reject);
          client.on('socket', (socket) =>
            socket.once('close', () => trace(id, 'client.tcp.closed')),
          );
        });
      } else {
        const response = await fetch(new URL('/' + route, direct), {
          headers: { 'x-request-id': id, 'cf-connecting-ip': '192.0.2.1' },
          signal: controller.signal,
        });
        if (response.status !== 200) throw Error('Synthetic stream admission failed.');
        reader = response.body.getReader();
        await reader.read();
      }
      state.cancelAt = Date.now();
      trace(id, mode === 'worker-abort' ? 'control.armed' : 'client.' + mode);
      if (mode === 'reader') await reader.cancel();
      else if (mode === 'socket') client.destroy();
      else if (mode === 'abort') controller.abort();
      const deadline = state.cancelAt + 5000;
      while (!state.closedAt && Date.now() < deadline) await wait(25);
      const passed = state.closedAt && state.closedAt - state.cancelAt <= 5000;
      const result = {
        id,
        result: passed ? 'PASS' : 'FAIL',
        cleanupMs: state.closedAt ? state.closedAt - state.cancelAt : null,
      };
      // Explicit forced cleanup is excluded from the target measurement.
      state.forcedAt = Date.now();
      if (!state.closedAt) state.response.destroy();
      controller.abort();
      await wait(100);
      result.trace = traces
        .filter((e) => e.id === id)
        .map((e) => ({
          stage: e.stage,
          relativeMs: e.at - state.cancelAt,
          forced: e.at >= state.forcedAt && !passed,
        }));
      results.push(result);
      console.log(JSON.stringify(result));
    }
    const output = path.resolve(
      __dirname,
      '../../.artifacts/realtime/cancellation-' +
        (process.argv.includes('--control') ? 'control' : boundary ? 'boundary' : 'diagnostic') +
        '-' +
        randomBytes(4).toString('hex') +
        '.json',
    );
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(
      output,
      JSON.stringify(
        {
          platform: process.platform,
          versions: {
            node: process.versions.node,
            miniflare: require('miniflare/package.json').version,
            workerd: require('workerd/package.json').version,
            compatibilityDate,
          },
          results,
        },
        null,
        2,
      ),
      { flag: 'wx' },
    );
    process.exitCode = results.every((result) => result.result === 'PASS') ? 0 : 1;
  } finally {
    for (const state of cases.values()) state.response?.destroy();
    await runtime.dispose();
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
