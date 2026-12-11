/* global URLSearchParams */
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript'),
  rx = require('rxjs');
const root = path.resolve(__dirname, '../..');
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    {
      exports,
      URLSearchParams,
      URL,
      Date,
      Intl,
      console,
      ...globals,
      require: (name) => dependencies[name] ?? {},
    },
    { filename: file },
  );
  return exports;
}
function signal(value) {
  const out = () => value;
  out.set = (v) => {
    value = v;
  };
  out.update = (f) => {
    value = f(value);
  };
  out.asReadonly = () => out;
  return out;
}
const formatting = load('src/app/shared/formatting/research-format.ts');
test('tooltip focus handoff waits for native popover operations and cancels superseded opens', () => {
  const Element = class {},
    Destroy = class {},
    queued = [],
    cleanup = [],
    panels = [];
  let nativeBusy = true,
    activeHost;
  const host = () => ({
    isConnected: true,
    parentElement: null,
    attrs: new Map([['aria-describedby', 'existing-help']]),
    getAttribute(k) {
      return this.attrs.get(k) ?? null;
    },
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
    removeAttribute(k) {
      this.attrs.delete(k);
    },
    getBoundingClientRect: () => ({
      left: 20,
      right: 60,
      top: 40,
      bottom: 80,
      width: 40,
      height: 40,
    }),
  });
  const document = {
    addEventListener() {},
    removeEventListener() {},
    body: { append() {} },
    createElement: () => {
      const p = {
        open: false,
        id: '',
        className: '',
        classList: { toggle() {} },
        style: {},
        setAttribute() {},
        addEventListener() {},
        matches: () => p.open,
        showPopover: () => {
          assert.equal(nativeBusy, false, 'Never open inside another native popover operation');
          p.open = true;
        },
        hidePopover: () => {
          p.open = false;
        },
        getBoundingClientRect: () => ({ width: 100, height: 24 }),
        remove() {
          p.open = false;
        },
        contains: () => false,
      };
      panels.push(p);
      return p;
    },
  };
  const { Tooltip } = load(
    'src/app/shared/components/tooltip.ts',
    {
      '@angular/core': {
        Directive: () => (c) => c,
        ElementRef: Element,
        DestroyRef: Destroy,
        inject: (k) =>
          k === Element ? { nativeElement: activeHost } : { onDestroy: (f) => cleanup.push(f) },
        input: (initial) => signal(initial),
        effect: (f) => f(),
      },
    },
    {
      document,
      window: { addEventListener() {}, removeEventListener() {} },
      innerWidth: 1366,
      innerHeight: 650,
      queueMicrotask: (f) => queued.push(f),
      setTimeout,
      clearTimeout,
      Node: class {},
    },
  );
  activeHost = host();
  const first = new Tooltip();
  first.text.set('First');
  first.focusIn();
  assert.equal(panels.length, 0);
  activeHost = host();
  const second = new Tooltip();
  second.text.set('Second');
  second.focusIn();
  nativeBusy = false;
  queued.splice(0).forEach((f) => f());
  assert.equal(panels.filter((p) => p.open).length, 1);
  second.hide();
  assert.equal(activeHost.getAttribute('aria-describedby'), 'existing-help');
  second.focusIn();
  cleanup.forEach((f) => f());
  queued.splice(0).forEach((f) => f());
  assert.equal(panels.filter((p) => p.open).length, 0);
});
test('social presentation preserves unavailable values, exact units and challenge semantics', () => {
  const m = load('src/app/features/social/social.models.ts', {
    '../../shared/formatting/research-format': formatting,
  });
  assert.equal(m.metricValue(null, 'xp'), 'Unavailable');
  assert.equal(m.metricValue(0, 'xp'), '0 XP');
  assert.equal(m.metricValue(6000, 'focus'), '1h 40m');
  assert.equal(m.metricValue(1, 'streak'), '1 day');
  assert.equal(m.metricValue(2, 'streak'), '2 days');
  assert.equal(
    m.objective({ type: 'race', metric: 'tasks', target: 3 }),
    'First to 3 completed tasks',
  );
  assert.equal(
    m.objective({ type: 'challenge', metric: 'xp', target: null }),
    'Highest xp at the deadline',
  );
  assert.equal(m.reasonLabel('deadline-without-target'), 'Deadline reached without a winner');
});
test('social facade preserves database pagination, versions and account-scoped contracts', () => {
  const Auth = class {},
    Api = class {},
    Recovery = class {},
    gate = { wait: 0 },
    Destroy = class {},
    calls = [],
    cleanup = [],
    changed = new rx.Subject(),
    auth = {
      researchChanged: changed,
      generation: () => 0,
      state: () => ({ kind: 'authenticated', user: { id: 'a' }, workspace: { id: 'w' } }),
    },
    api = {
      get: (url) => {
        calls.push(['GET', url]);
        return rx.of({});
      },
      change: (...args) => {
        calls.push(args);
        return rx.of({ friendCode: 'SYNTHETIC' });
      },
    };
  const { SocialData } = load(
    'src/app/features/social/social-data.ts',
    {
      '@angular/core': {
        Injectable: () => (c) => c,
        DestroyRef: Destroy,
        inject: (key) =>
          key === Api
            ? api
            : key === Auth
              ? auth
              : key === Recovery
                ? { delay: () => gate.wait, scopes: () => ['write'] }
                : { onDestroy: (fn) => cleanup.push(fn) },
        signal,
      },
      rxjs: rx,
      '../../core/auth/auth-session': { AuthSession: Auth },
      '../../core/services/research-api': { ResearchApi: Api },
      '../../core/services/sync-recovery': { SyncRecovery: Recovery },
      '@angular/common/http': {
        HttpErrorResponse: class extends Error {
          constructor(options) {
            super();
            Object.assign(this, options);
          }
        },
      },
      '../../core/services/sync-leader': { backgroundChannel: () => null },
    },
    { crypto: { randomUUID: () => 'synthetic-tab' } },
  );
  const data = new SocialData();
  data.friends('incoming', 2, 'a & b').subscribe();
  assert.match(calls[0][1], /pageSize=5/);
  assert.match(calls[0][1], /page=2/);
  assert.match(calls[0][1], /search=a\+%26\+b/);
  data.friendAction({ id: 'pair', version: 4 }, 'accept').subscribe();
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1])), [
    'POST',
    'friends/pair/accept',
    { version: 4 },
  ]);
  data.competitionAction({ id: 'contest', version: 3 }, 'withdraw').subscribe();
  assert.equal(JSON.stringify(calls[2]).includes('workspaceId'), false);
  assert.equal(JSON.stringify(calls[2]).includes('score'), false);
  data.initialize().subscribe();
  assert.equal(data.code(), 'SYNTHETIC');
  changed.next();
  assert.equal(data.revision(), 3);
  const contextAt = calls.length;
  data.context('owned-notice').subscribe();
  data.context('owned-notice').subscribe();
  assert.equal(calls.length, contextAt + 1, 'unchanged context is reused');
  data.context('owned-notice', true).subscribe();
  assert.equal(calls.length, contextAt + 2, 'explicit action revalidates authority');
  data.invalidateContexts();
  data.context('owned-notice').subscribe();
  assert.equal(calls.length, contextAt + 3);
  gate.wait = 1000;
  const beforeBlocked = calls.length;
  data.friendAction({ id: 'pair', version: 4 }, 'accept').subscribe({
    error: (error) => assert.equal(error.status, 429),
  });
  assert.equal(calls.length, beforeBlocked, 'known cooldown does not send or queue a command');
  cleanup.forEach((f) => f());
  assert.equal(data.code(), '');
});
test('notification synchronization skips empty claims and unchanged-data stamps, preserving visible state on failure', () => {
  const Data = class {},
    Destroy = class {},
    Recovery = class {},
    Toast = class {};
  const cleanup = [],
    pending = [],
    wins = [];
  let poll,
    claims = 0,
    invalidations = 0;
  const data = {
    revision: signal(0),
    noticeRevision: signal(0),
    epoch: 0,
    victoryBoundary: () => rx.of({ since: '2026-12-11T12:00:00.000Z' }),
    notices: () => {
      const reply = new rx.Subject();
      pending.push(reply);
      return reply;
    },
    claimVictories: () => {
      claims++;
      return rx.of({ items: [{ id: 'win', metric: 'tasks', target: 1 }] });
    },
    invalidateContexts: () => {
      invalidations++;
    },
    watch: (_key, load, next, error) => {
      const refresh = () => load().subscribe({ next, error });
      poll = { refresh, destroy() {} };
      cleanup.push(poll.destroy);
      refresh();
      return poll;
    },
  };
  const { setChanged } = load('src/app/features/social/silent-refresh.ts', {
    '@angular/core': { untracked: (f) => f() },
  });
  const { NotificationsState } = load('src/app/features/social/notifications-state.ts', {
    '@angular/core': {
      Injectable: () => (c) => c,
      DestroyRef: Destroy,
      signal,
      inject: (key) =>
        key === Data
          ? data
          : key === Recovery
            ? { delay: () => 0 }
            : key === Toast
              ? { showAchievement: (win) => wins.push(win) }
              : { destroyed: false, onDestroy: (f) => cleanup.push(f) },
      effect: (f) => f((fn) => cleanup.push(fn)),
    },
    './social-data': { SocialData: Data },
    './silent-refresh': { setChanged },
    './social-sync': { socialFingerprint: JSON.stringify },
    '../../core/services/sync-recovery': { SyncRecovery: Recovery },
    '../../core/services/toast.service': { ToastService: Toast },
    '../../core/services/research-api': { researchError: () => 'Unavailable' },
    './social.models': { metricLabel: () => 'Tasks', metricValue: () => '1' },
    rxjs: rx,
  });
  const state = new NotificationsState();
  const page = {
    items: [],
    unread: 0,
    pagination: { total: 0 },
    pollAfterSeconds: 30,
    victoryPending: false,
  };
  pending.shift().next(page);
  assert.equal(claims, 0);
  assert.equal(state.stamp(), 1);
  const reference = state.recent();
  poll.refresh();
  pending.shift().next({ ...page });
  assert.equal(state.stamp(), 1);
  assert.equal(state.recent(), reference);
  assert.equal(invalidations, 1);
  poll.refresh();
  pending.shift().next({ ...page, victoryPending: true });
  assert.equal(claims, 1);
  assert.equal(wins.length, 1);
  pending.shift().next(page);
  poll.refresh();
  pending.shift().error(new Error('temporary failure'));
  assert.equal(state.error(), '');
  assert.equal(state.recent(), reference);
  assert.equal(claims, 1);
  cleanup.forEach((f) => f());
});

test('social watcher coordinates visible polling, coalesces events and honors scoped recovery without replaying work', () => {
  let leader,
    tick,
    now = 100000,
    blocked = false,
    alive = true,
    readCount = 0;
  const timers = new Map(),
    listeners = new Map(),
    requests = [],
    sent = [];
  const ready = new rx.Subject(),
    channel = { postMessage: (m) => sent.push(m), close() {} };
  const document = {
    visibilityState: 'visible',
    addEventListener: (k, f) => listeners.set(k, f),
    removeEventListener: (k) => listeners.delete(k),
  };
  const { watchSocial } = load(
    'src/app/features/social/social-sync.ts',
    {
      '../../core/services/sync-leader': {
        backgroundChannel: () => channel,
        visibleSyncLeader: (_key, changed) => {
          leader = changed;
          changed(true);
          return () => changed(false);
        },
      },
    },
    {
      document,
      window: { addEventListener() {}, removeEventListener() {} },
      Date: class extends Date {
        static now() {
          return now;
        }
      },
      crypto: { randomUUID: () => 'this-tab' },
      setTimeout: (f) => {
        const id = {};
        timers.set(id, f);
        return id;
      },
      clearTimeout: (id) => timers.delete(id),
      setInterval: (f, ms) => {
        assert.equal(ms, 30000);
        tick = f;
        return 1;
      },
      clearInterval() {},
    },
  );
  const flush = () => {
    const tasks = [...timers.values()];
    timers.clear();
    tasks.forEach((f) => f());
  };
  const accepted = [];
  const watcher = watchSocial(
    'friends:1',
    'a:w',
    { delay: () => (blocked ? 1000 : 0), ready$: ready },
    () => alive,
    () => {
      readCount++;
      const r = new rx.Subject();
      requests.push(r);
      return r;
    },
    (value) => accepted.push(value),
    () => {},
  );
  flush();
  watcher.refresh();
  watcher.refresh();
  tick();
  flush();
  assert.equal(readCount, 1);
  requests[0].next({ score: 1, asOf: 'first' });
  requests[0].complete();
  flush();
  assert.equal(readCount, 2, 'one explicit refresh is coalesced, not each missed tick');
  requests[1].next({ score: 1, asOf: 'second' });
  requests[1].complete();
  assert.equal(sent.length, 1, 'unchanged values do not broadcast refresh cascades');
  document.visibilityState = 'hidden';
  now += 30000;
  tick();
  flush();
  assert.equal(readCount, 2);
  document.visibilityState = 'visible';
  blocked = true;
  tick();
  flush();
  assert.equal(readCount, 2);
  blocked = false;
  ready.next();
  flush();
  assert.equal(readCount, 3);
  requests[2].next({ score: 2 });
  requests[2].complete();
  leader(false);
  now += 30000;
  tick();
  flush();
  assert.equal(readCount, 3, 'a coordinated follower does not periodically poll');
  channel.onmessage({ data: { ...sent[0], scope: 'other:workspace', source: 'other-tab' } });
  flush();
  assert.equal(readCount, 3, 'another account cannot invalidate this snapshot');
  channel.onmessage({ data: { ...sent[0], source: 'other-tab' } });
  flush();
  assert.equal(readCount, 4, 'changed data immediately invalidates a follower');
  alive = false;
  requests[3].next({ score: 999 });
  requests[3].complete();
  assert.equal(accepted.length, 3, 'late private data is ignored');
  watcher.refresh();
  flush();
  assert.equal(readCount, 4);
  watcher.destroy();
  assert.equal(listeners.size, 0);
});
test('social watcher keeps bounded visible per-tab polling when invalidation delivery is unavailable', () => {
  let now = 100000,
    tick,
    reads = 0;
  const tasks = [],
    ready = new rx.Subject();
  const document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  const { watchSocial } = load(
    'src/app/features/social/social-sync.ts',
    {
      '../../core/services/sync-leader': {
        backgroundChannel: () => null,
        visibleSyncLeader: () => {
          throw Error('Do not elect a leader without a follower invalidation channel');
        },
      },
    },
    {
      document,
      window: { addEventListener() {}, removeEventListener() {} },
      Date: class extends Date {
        static now() {
          return now;
        }
      },
      crypto: { randomUUID: () => 'fallback' },
      setTimeout: (f) => {
        tasks.push(f);
        return 1;
      },
      clearTimeout() {},
      setInterval: (f) => {
        tick = f;
        return 1;
      },
      clearInterval() {},
    },
  );
  const flush = () => {
    while (tasks.length) tasks.shift()();
  };
  const watcher = watchSocial(
    'notices',
    'a:w',
    { delay: () => 0, ready$: ready },
    () => true,
    () => {
      reads++;
      return rx.of({ unread: 0 });
    },
    () => {},
    () => {},
  );
  flush();
  assert.equal(reads, 1);
  document.visibilityState = 'hidden';
  now += 30000;
  tick();
  flush();
  assert.equal(reads, 1);
  document.visibilityState = 'visible';
  tick();
  flush();
  assert.equal(reads, 2);
  watcher.destroy();
});

test('silent snapshots retain unchanged references and distinguish query changes from background ticks', () => {
  const { RefreshSnapshot, setChanged } = load('src/app/features/social/silent-refresh.ts', {
    '@angular/core': { untracked: (f) => f() },
  });
  const snapshot = new RefreshSnapshot();
  assert.equal(snapshot.begin('friends:1'), true);
  snapshot.accept();
  assert.equal(snapshot.begin('friends:1'), false);
  assert.equal(snapshot.begin('friends:2'), true);
  const original = { items: [{ id: 'same', score: 0 }], period: { asOf: 'old' } },
    target = signal(original);
  setChanged(target, { items: [{ id: 'same', score: 0 }], period: { asOf: 'new' } });
  assert.equal(target(), original);
  setChanged(target, { items: [{ id: 'same', score: 1 }], period: { asOf: 'new' } });
  assert.notEqual(target(), original);
  assert.equal(target().items[0].score, 1);
});
test('comparative challenge scores handle zero, tied leaders and ineligible participants without target percentages', () => {
  const { challengeComparison } = load('src/app/features/social/social.models.ts', {
    '../../shared/formatting/research-format': formatting,
  });
  const c = {
    metric: 'tasks',
    leadingScore: 10,
    currentUser: { status: 'accepted', rank: 2, score: 4 },
  };
  assert.equal(challengeComparison(c).ownWidth, 40);
  assert.match(challengeComparison(c).label, /6 tasks behind/);
  assert.match(
    challengeComparison({ ...c, currentUser: { status: 'accepted', rank: 1, score: 10 } }).label,
    /Leading position/,
  );
  const zero = challengeComparison({
    ...c,
    leadingScore: 0,
    currentUser: { status: 'accepted', rank: 1, score: 0 },
  });
  assert.equal(zero.ownWidth, 0);
  assert.equal(zero.leaderWidth, 0);
  assert.match(zero.label, /at zero/);
  assert.equal(
    challengeComparison({ ...c, currentUser: { status: 'withdrawn', rank: null, score: 4 } })
      .available,
    false,
  );
  assert.equal(challengeComparison({ ...c, leadingScore: null }).available, false);
});
test('partial invitation recovery retains the saved competition and never replays successful or ambiguous invitations', () => {
  const { CompetitionEditor } = load('src/app/features/social/competition-editor.ts', {
    '@angular/core': { Component: () => (c) => c },
    '@angular/core/rxjs-interop': { takeUntilDestroyed: () => rx.identity },
    rxjs: rx,
    '../../core/services/research-api': { researchErrorDetails: () => 'Temporary failure' },
  });
  const editor = Object.create(CompetitionEditor.prototype),
    calls = [],
    saved = [];
  Object.assign(editor, {
    selected: signal(['a', 'b', 'c']),
    excluded: signal([]),
    busy: signal(true),
    error: signal(''),
    uncertain: signal(false),
    persisted: signal({ id: 'saved', version: 1 }),
    competition: () => null,
    inviteOnly: () => false,
    toast: { show() {} },
    saved: { emit: (id) => saved.push(id) },
    data: {
      invite: (_c, id) => {
        calls.push(id);
        return id === 'b' ? rx.throwError(() => new Error('Ambiguous')) : rx.of({});
      },
      competition: () =>
        rx.of({ id: 'saved', version: 1, participants: [{ userId: 'a' }, { userId: 'b' }] }),
      saveCompetition: () => assert.fail('Must never create again'),
    },
  });
  editor.sendInvitations(editor.persisted());
  assert.deepEqual(Array.from(editor.selected()), ['b', 'c']);
  assert.equal(editor.uncertain(), true);
  assert.match(editor.error(), /Competition saved/);
  editor.inspect();
  assert.deepEqual(Array.from(editor.selected()), ['c']);
  assert.equal(editor.uncertain(), false);
  editor.confirm();
  assert.deepEqual(calls, ['a', 'b', 'c']);
  assert.deepEqual(saved, ['saved']);
});
test('private HTTP boundary verifies social account/session without relaxing research workspace authority', async () => {
  const Auth = class {},
    Destroy = class {},
    ended = new rx.Subject(),
    disposed = [],
    stale = class extends Error {},
    state = {
      kind: 'authenticated',
      user: { id: 'user-a' },
      workspace: { id: 'workspace-a' },
      sessionId: 'session-a',
    },
    auth = {
      generation: () => 1,
      state: () => state,
      ended$: ended,
      researchChanged: new rx.Subject(),
      notifyResearchChange: () => {
        throw Error('Social writes must not invalidate research');
      },
      bootstrap: () => {
        auth.revalidated = true;
      },
    };
  class Response {
    constructor(user, session, workspace) {
      this.headers = {
        get: (k) =>
          ({ 'X-PhDQ-User': user, 'X-PhDQ-Session': session, 'X-PhDQ-Workspace': workspace })[k] ??
          null,
      };
      this.body = {};
    }
  }
  class HttpError extends Error {}
  const { ResearchScope } = load('src/app/core/auth/research-scope.ts', {
    '@angular/core': {
      Injectable: () => (c) => c,
      DestroyRef: Destroy,
      inject: (k) => (k === Auth ? auth : { onDestroy: (f) => disposed.push(f) }),
      signal,
      effect: (f) => f(),
      untracked: (f) => f(),
    },
    '@angular/common/http': {
      HttpClient: class {},
      HttpResponse: Response,
      HttpErrorResponse: HttpError,
    },
    rxjs: rx,
    './auth-session': {
      AuthSession: Auth,
      AUTH_LOCAL_ERROR: 'local',
      PRIVATE_GENERATION: 'generation',
      StaleAuthentication: stale,
    },
  });
  const scope = new ResearchScope();
  const request = (url) => ({
    url,
    method: 'POST',
    body: {},
    context: {
      set() {
        return this;
      },
    },
    clone() {
      return this;
    },
  });
  await rx.firstValueFrom(
    scope.handle(request('/api/friends/requests'), {
      request: () => rx.of(new Response('user-a', 'session-a', null)),
    }),
  );
  assert.equal(auth.revalidated, undefined);
  await assert.rejects(
    () =>
      rx.firstValueFrom(
        scope.handle(request('/api/friends/requests'), {
          request: () => rx.of(new Response('user-b', 'session-a', null)),
        }),
      ),
    stale,
  );
  assert.equal(auth.revalidated, true);
  await assert.rejects(
    () =>
      rx.firstValueFrom(
        scope.handle(request('/api/goals'), {
          request: () => rx.of(new Response('user-a', 'session-a', 'workspace-b')),
        }),
      ),
    stale,
  );
  disposed.forEach((f) => f());
  await assert.rejects(
    () =>
      rx.firstValueFrom(
        scope.handle(request('/api/notifications'), {
          request: () => rx.of(new Response('user-a', 'session-a')),
        }),
      ),
    stale,
  );
});
