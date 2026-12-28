/* global window, Headers, Request */
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const { Miniflare } = require('miniflare');
const { compatibilityDate } = require('workerd');
const { build } = require('esbuild');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { coreHarness } = require(path.join(backend, 'test/research-isolation/helpers.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
const load = (file, name) => require(path.join(backend, 'dist-auth', file))[name];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw Error('Bounded condition timed out');
    await wait(25);
  }
}
const bindings = {
  PHDQ_DEPLOYMENT_ENV: 'production',
  PHDQ_PUBLIC_ORIGIN: 'https://fixture.pages.dev',
  PHDQ_API_ORIGIN: 'https://fixture.onrender.com',
  PHDQ_PROXY_SECRET: randomBytes(32).toString('hex'),
};
function headers(actor) {
  return {
    'cf-connecting-ip': '192.0.2.1',
    Cookie: [...actor.client.jar].map(([k, v]) => k + '=' + v).join('; '),
  };
}

test(
  'local Workers and browser real-time boundaries with actual synthetic application authentication',
  { timeout: 180000 },
  async (t) => {
    const h = await coreHarness(false, undefined, {
      REALTIME_ENABLED: 'true',
      REALTIME_MAX_CONNECTIONS: '8',
      REALTIME_SESSION_ATTEMPTS: '60',
      REALTIME_IP_ATTEMPTS: '300',
    });
    // Streaming/TTL tests need a progressing clock, unlike deterministic command tests.
    h.clock.now = () => new Date();
    t.after(() => h.close());
    const actor = await h.actor('sse-browser@example.test'),
      other = await h.actor('sse-other@example.test'),
      transportActor = await h.actor('sse-transport@example.test');
    const gateway = h.app.get(
      load('modules/realtime/business/services/realtime-gateway', 'RealtimeGateway'),
    );
    const publisher = h.app.get(
      load('modules/realtime/business/services/realtime-publisher', 'RealtimePublisher'),
    );
    const repo = h.app.get(
      load('modules/realtime/persistence/repositories/realtime.repository', 'RealtimeRepository'),
    );
    const counts = { streams: 0, reads: 0 },
      cancellation = [];
    // Only this test adapter maps fixed synthetic HTTPS hosts to the owned loopback API.
    // Test-mode origins remain loopback; production middleware is neither changed nor bypassed in source.
    const send = async (url, init) => {
      const target = new URL(url);
      assert.equal(target.origin, bindings.PHDQ_API_ORIGIN);
      const mapped = new Headers(init.headers);
      if (mapped.has('origin')) mapped.set('origin', h.env.AUTH_PUBLIC_ORIGIN);
      return fetch(h.base + target.pathname + target.search, { ...init, headers: mapped });
    };
    const source = fs.readFileSync(
      path.resolve(__dirname, '../../hosting/cloudflare/api-proxy.mjs'),
      'utf8',
    );
    const runtime = new Miniflare({
      rootPath: path.resolve(__dirname, '../..'),
      modulesRoot: path.resolve(__dirname, '../..'),
      host: '127.0.0.1',
      port: 0,
      compatibilityDate,
      compatibilityFlags: ['enable_request_signal'],
      unsafeDirectSockets: [{ host: '127.0.0.1', port: 0 }],
      bindings,
      modules: [
        {
          type: 'ESModule',
          path: path.join(__dirname, 'worker.fixture.mjs'),
          contents:
            source +
            `\nexport default {fetch(original,env){const url=new URL(original.url);
            const request={url:env.PHDQ_PUBLIC_ORIGIN+url.pathname+url.search,method:original.method,headers:original.headers,body:original.body,signal:original.signal};
            return proxyApi({request,env},(url,options)=>{
            if(new URL(url).origin!==env.PHDQ_API_ORIGIN)throw Error('Isolated origin mismatch');
            const target=new URL(url), headers=new Headers(options.headers);
            if(headers.has('origin'))headers.set('origin',${JSON.stringify(h.env.AUTH_PUBLIC_ORIGIN)});
            return fetch(${JSON.stringify(h.base)}+target.pathname+target.search,{...options,headers});
          });}};`,
        },
      ],
    });
    t.after(() => runtime.dispose());
    await t.test(
      'native Workers headers do not terminate an authenticated body at 70/75 seconds',
      async () => {
        const start = Date.now();
        const response = await runtime.dispatchFetch(
          bindings.PHDQ_PUBLIC_ORIGIN + '/api/events/stream',
          { headers: headers(transportActor) },
        );
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /private/);
        const reader = response.body.getReader();
        let frames = 0,
          last = 0,
          first = 0;
        while (last < 75000) {
          const chunk = await reader.read();
          assert.equal(chunk.done, false);
          last = Date.now() - start;
          if (!first) first = last;
          frames++;
        }
        assert.ok(frames >= 6);
        t.diagnostic(JSON.stringify({ firstFrameMs: first, lastFrameMs: last, chunks: frames }));
        await reader.cancel();
        // Cleanup is deliberately separate from the cancellation criterion below.
        await transportActor.client.request('/auth/logout', {});
        await until(() => gateway.diagnostics().connections === 0);
      },
    );
    await t.test(
      'native Workers cancellation reaches the real loopback backend without a Node service bridge',
      async () => {
        const failed = [];
        for (const mode of ['fetch abort', 'reader.cancel']) {
          const cancelActor = await h.actor(
            'sse-cancel-' + failed.length + '-' + mode.replace(/[^a-z]/g, '') + '@example.test',
          );
          try {
            const abort = new globalThis.AbortController();
            const local = await runtime.unsafeGetDirectURL();
            const response = await fetch(new URL('/api/events/stream', local), {
              headers: headers(cancelActor),
              signal: abort.signal,
            });
            assert.equal(response.status, 200);
            const reader = response.body.getReader();
            await reader.read();
            const began = Date.now();
            if (mode === 'reader.cancel') await reader.cancel();
            else abort.abort();
            await until(() => gateway.diagnostics().connections === 0);
            cancellation.push({
              path: 'Native Workers ' + mode,
              ms: Date.now() - began,
              result: 'PASS',
            });
          } catch {
            failed.push(mode);
            cancellation.push({
              path: 'Native Workers ' + mode,
              result: 'FAIL',
              reason: 'No backend teardown within five seconds',
            });
          } finally {
            // Revoke only this synthetic fixture; never count forced cleanup as cancellation success.
            await cancelActor.client.request('/auth/logout', {});
            await until(() => gateway.diagnostics().connections === 0);
          }
        }
        assert.deepEqual(
          failed,
          [],
          'Workers cancellation must meet the unchanged five-second target',
        );
      },
    );
    const { proxyApi } = await import('../../hosting/cloudflare/api-proxy.mjs');
    const compiled = await build({
      stdin: {
        contents: `
    import '@angular/compiler';
    import {signal} from '@angular/core';
    import {createApplication} from '@angular/platform-browser';
    import {SyncRecovery} from './src/app/core/services/sync-recovery';
    import {RealtimeService,REALTIME_ENABLED} from './src/app/core/services/realtime.service';
    import {AuthSession} from './src/app/core/auth/auth-session';
    window.metrics={reconciles:0,invalidations:0,lost:0};window.active=true;window.visible=true;
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.visible?'visible':'hidden'});
    if(new URL(location.href).searchParams.has('fallback'))Object.defineProperty(navigator,'locks',{value:undefined,configurable:true});
    const scope=window.config.scope;
    const state=signal({kind:'authenticated',user:{id:scope.user},workspace:{id:scope.workspace},sessionId:scope.session});
    const generation=signal(1), auth={state,generation,invalidate:()=>{window.metrics.lost++;window.active=false;state.set({kind:'unauthenticated'});generation.update(n=>n+1);}};
    const disabled=new URL(location.href).searchParams.has('disabled');
    const app=await createApplication({providers:[{provide:AuthSession,useValue:auth},...(disabled?[]:[{provide:REALTIME_ENABLED,useValue:true}])]});
    const recovery=app.injector.get(SyncRecovery);recovery.setContext(scope.user);window.testRecovery=recovery;
    const service=app.injector.get(RealtimeService);
    const read=async signal=>{const r=await fetch('/api/goals',{signal});if(!r.ok)throw Error('Authoritative read failed');await r.json();if(signal.aborted||!window.active)throw Error('Stale');};
    service.register({key:'browser',resources:['goals'],reconcile:async s=>{await read(s);window.metrics.reconciles++;},
      invalidate:async(e,s)=>{await read(s);window.metrics.invalidations+=e.length;}});
    Object.defineProperty(window,'testConnection',{get:()=>service.connection});
    window.dispose=()=>{window.active=false;app.destroy();};window.initialized=true;
    window.changeGeneration=()=>{window.active=false;generation.update(n=>n+1);state.set({kind:'unauthenticated'});};
    window.hide=()=>{window.visible=false;document.dispatchEvent(new Event('visibilitychange'));};
    window.show=()=>{window.visible=true;document.dispatchEvent(new Event('visibilitychange'));};
  `,
        resolveDir: path.resolve(__dirname, '../..'),
        loader: 'ts',
      },
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      logLevel: 'silent',
    });
    const server = http.createServer(async (req, res) => {
      try {
        if (req.url === '/client.js') {
          res.setHeader('content-type', 'text/javascript');
          res.end(compiled.outputFiles[0].contents);
          return;
        }
        if (!req.url.startsWith('/api/')) {
          const chosen = req.url.includes('other') ? other : actor,
            c = chosen.context;
          const scope = {
            user: c.userId,
            workspace: c.workspaceId,
            session: c.identity.sessionId,
            generation: 1,
          };
          res.setHeader('content-type', 'text/html');
          res.end(
            `<script>window.config=${JSON.stringify({ scope })}</script><script type="module" src="/client.js"></script>`,
          );
          return;
        }
        if (req.url.startsWith('/api/events/stream')) counts.streams++;
        else counts.reads++;
        const controller = new globalThis.AbortController();
        res.once('close', () => controller.abort());
        const hs = new Headers(req.headers);
        hs.set('cf-connecting-ip', '192.0.2.1');
        if (hs.has('origin')) hs.set('origin', bindings.PHDQ_PUBLIC_ORIGIN);
        const response = await proxyApi(
          {
            request: new Request(bindings.PHDQ_PUBLIC_ORIGIN + req.url, {
              headers: hs,
              signal: controller.signal,
            }),
            env: bindings,
          },
          send,
        );
        res.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body)
          Readable.fromWeb(response.body)
            .on('error', () => res.destroy())
            .pipe(res);
        else res.end();
      } catch {
        res.destroy();
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    });
    const origin = 'http://127.0.0.1:' + server.address().port,
      browser = await launchBrowser();
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.addCookies(
      [...actor.client.jar].map(([name, value]) => ({
        name,
        value,
        url: origin,
        httpOnly: true,
        sameSite: 'Lax',
      })),
    );
    let one = await context.newPage(),
      two = await context.newPage();
    const publish = () =>
      h.writer.run(actor.context, ['GOAL_UPDATE'], (tx) =>
        publisher.publish(tx, actor.context, {
          type: 'sync.invalidated',
          aggregate: { type: 'goals', id: 'synthetic-invalidation', version: 1 },
          payload: { reason: 'updated' },
        }),
      );
    await t.test(
      'actual Web Locks elect one leader; followers independently reconcile and transfer leadership',
      async () => {
        await one.goto(origin);
        await one.waitForFunction(() => window.metrics?.reconciles > 0);
        await two.goto(origin);
        await two.waitForFunction(() => window.metrics?.reconciles > 0);
        await until(() => gateway.diagnostics().connections === 1);
        assert.equal(counts.streams, 1);
        await publish();
        await one.waitForFunction(
          () => window.metrics.invalidations > 0 || window.metrics.reconciles > 1,
        );
        await two.waitForFunction(
          () => window.metrics.invalidations > 0 || window.metrics.reconciles > 1,
        );
        const first = await one.evaluate(() => !!window.testConnection.controller),
          leader = first ? one : two,
          follower = first ? two : one;
        const at = Date.now();
        await leader.evaluate(() => window.hide());
        await until(() => counts.streams >= 2 && gateway.diagnostics().connections === 1);
        cancellation.push({
          path: 'Browser visibility/lock handoff',
          ms: Date.now() - at,
          result: 'PASS',
        });
        assert.equal(await follower.evaluate(() => !!window.testConnection.controller), true);
        const begin = Date.now();
        await follower.close();
        await until(() => gateway.diagnostics().connections === 0);
        cancellation.push({ path: 'Browser tab closure', ms: Date.now() - begin, result: 'PASS' });
        await leader.evaluate(() => window.dispose());
        await leader.close();
      },
    );
    await t.test(
      'no-Web-Locks lease fallback, reader cancel, cursor forwarding and real account separation',
      async () => {
        one = await context.newPage();
        two = await context.newPage();
        await one.goto(origin + '/?fallback');
        await two.goto(origin + '/?fallback');
        await until(() => gateway.diagnostics().connections === 1);
        await wait(500);
        assert.equal(gateway.diagnostics().connections, 1);
        const total = counts.streams;
        const foreign = await browser.newContext();
        await foreign.addCookies(
          [...other.client.jar].map(([name, value]) => ({
            name,
            value,
            url: origin,
            httpOnly: true,
            sameSite: 'Lax',
          })),
        );
        const otherPage = await foreign.newPage();
        await otherPage.goto(origin + '/?other');
        await otherPage.waitForFunction(() => window.metrics.reconciles > 0);
        await otherPage.waitForFunction(
          () => !!window.testConnection.cursor && !window.testConnection.reconciliation,
        );
        await wait(150);
        await until(() => gateway.diagnostics().connections === 2);
        const before = await otherPage.evaluate(() => ({ ...window.metrics }));
        await publish();
        await wait(300);
        assert.deepEqual(await otherPage.evaluate(() => ({ ...window.metrics })), before);
        assert.equal(counts.streams, total + 1);
        await foreign.close();
        const leader = (await one.evaluate(() => !!window.testConnection.controller)) ? one : two;
        await leader.evaluate(() => window.hide());
        await until(() => gateway.diagnostics().connections === 1);
        const remaining = leader === one ? two : one;
        await remaining.evaluate(() => window.dispose());
        await until(() => gateway.diagnostics().connections === 0);
        await leader.evaluate(() => window.dispose());
        await context.close();
        const audience = load(
            'modules/realtime/api/dtos/event.dto',
            'eventAudience',
          )(actor.context),
          channel = await repo.head(audience);
        const cursor = load('modules/realtime/api/dtos/event.dto', 'cursor')(audience, channel, 0);
        const abort = new globalThis.AbortController(),
          response = await fetch(origin + '/api/events/stream', {
            headers: { ...headers(actor), 'Last-Event-ID': cursor },
            signal: abort.signal,
          });
        assert.equal(response.status, 200);
        const reader = response.body.getReader();
        const first = await reader.read();
        assert.match(Buffer.from(first.value).toString(), /"resync":false/);
        const begin = Date.now();
        await reader.cancel();
        await until(() => gateway.diagnostics().connections === 0);
        cancellation.push({
          path: 'Native fetch reader.cancel',
          ms: Date.now() - begin,
          result: 'PASS',
        });
        const secondAbort = new globalThis.AbortController();
        const second = await fetch(origin + '/api/events/stream', {
          headers: headers(actor),
          signal: secondAbort.signal,
        });
        assert.equal(second.status, 200);
        const start = Date.now();
        secondAbort.abort();
        await until(() => gateway.diagnostics().connections === 0);
        cancellation.push({
          path: 'Native fetch AbortController',
          ms: Date.now() - start,
          result: 'PASS',
        });
      },
    );
    await t.test(
      'Angular default-off registration is inert and generation changes dispose stale transport',
      async () => {
        const fresh = await browser.newContext();
        await fresh.addCookies(
          [...actor.client.jar].map(([name, value]) => ({
            name,
            value,
            url: origin,
            httpOnly: true,
            sameSite: 'Lax',
          })),
        );
        const page = await fresh.newPage(),
          before = { ...counts };
        page.on('pageerror', (error) => t.diagnostic('Angular fixture: ' + error.message));
        await page.goto(origin + '/?disabled');
        await page.waitForFunction(() => window.initialized);
        await wait(250);
        assert.deepEqual(counts, before);
        assert.equal(await page.evaluate(() => !!window.testConnection), false);
        await page.evaluate(() => window.dispose());
        await page.goto(origin);
        await page.waitForFunction(() => window.metrics.reconciles > 0);
        await until(() => gateway.diagnostics().connections === 1);
        await page.evaluate(() => window.changeGeneration());
        await until(() => gateway.diagnostics().connections === 0);
        assert.equal(await page.evaluate(() => !!window.testConnection), false);
        await fresh.close();
      },
    );
    t.diagnostic(JSON.stringify({ cancellation, counts, poolMaximum: 5 }));
  },
);
