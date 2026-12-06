const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
require('@angular/compiler');
const {
  createEnvironmentInjector,
  Injector,
  runInInjectionContext,
  signal,
} = require('@angular/core');
const root = path.resolve(__dirname, '../../src'),
  original = Module._extensions['.ts'];
Module._extensions['.ts'] = (mod, file) => {
  if (!file.startsWith(root)) return original(mod, file);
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
};
const { Router } = require('@angular/router');
const { HttpErrorResponse } = require('@angular/common/http');
const { AuthSession } = require('../../src/app/core/auth/auth-session.ts');
const { ResearchScope } = require('../../src/app/core/auth/research-scope.ts');
const { GooglePopup } = require('../../src/app/core/auth/google-popup.ts');
const { ToastService } = require('../../src/app/core/services/toast.service.ts');
const { Account } = require('../../src/app/features/account/account.ts');
const { orderedSessions } = require('../../src/app/features/account/account.models.ts');
const { initializationGuard, journeyGuard } = require('../../src/app/core/auth/auth.guards.ts');
const { helpMatches } = require('../../src/app/features/help/help.ts');
const { Pagination } = require('../../src/app/shared/components/pagination.ts');
const row = (i) => ({
  id: String(i),
  current: i === 0,
  lastActivityAt: new Date(1700000000000 + i * 60000).toISOString(),
});
async function fixture() {
  const state = signal({
    kind: 'authenticated',
    user: { displayName: 'Demo researcher', timezone: 'UTC' },
    workspace: { name: 'Research workspace' },
  });
  const calls = [],
    notices = [];
  const auth = {
    state,
    generation: () => 1,
    accountRead: async () => Array.from({ length: 13 }, (_, i) => row(i)),
    accountAction: async (endpoint, body) => {
      calls.push({ endpoint, body });
    },
    refreshAccount: async () => {},
  };
  const injector = createEnvironmentInjector(
    [
      Account,
      { provide: AuthSession, useValue: auth },
      { provide: ResearchScope, useValue: { generation: 1, active: () => true } },
      { provide: Router, useValue: {} },
      { provide: GooglePopup, useValue: {} },
      { provide: ToastService, useValue: { show: (text) => notices.push(text) } },
    ],
    Injector.NULL,
  );
  const account = injector.get(Account);
  await new Promise((resolve) => setTimeout(resolve));
  return { account, auth, calls, notices, destroy: () => injector.destroy() };
}
test('current session is first, other sessions are newest first and account paging stays at five', async () => {
  assert.deepEqual(
    orderedSessions([row(1), row(0), row(3)]).map((r) => r.id),
    ['0', '3', '1'],
  );
  const f = await fixture();
  try {
    assert.equal(f.account.currentSession().id, '0');
    assert.equal(f.account.visibleSessions().length, 5);
    assert.equal(f.account.visibleSessions()[0].id, '12');
    f.account.page.set(3);
    assert.equal(f.account.visibleSessions().length, 2);
    f.account.sessions.set([row(0), row(1)]);
    assert.equal(f.account.currentPage(), 1);
    assert.equal(f.account.visibleSessions().length, 1);
  } finally {
    f.destroy();
  }
});
test('focused name editors send only their intended field and close after explicit successful saving', async () => {
  const f = await fixture(),
    dialog = {
      showModal() {},
      querySelector() {
        return null;
      },
      close() {
        this.closed = true;
      },
    };
  try {
    f.account.openEditor('profile', dialog);
    f.account.name.set(' Updated name ');
    await f.account.saveName(dialog);
    assert.deepEqual(f.calls, [
      {
        endpoint: 'profile',
        body: { displayName: 'Updated name', expectedDisplayName: 'Demo researcher' },
      },
    ]);
    assert.equal(dialog.closed, true);
    assert.equal(f.account.dirty(), false);
    f.account.openEditor('workspace', dialog);
    f.account.name.set('New workspace');
    await f.account.saveName(dialog);
    assert.deepEqual(f.calls[1], {
      endpoint: 'workspace',
      body: { name: 'New workspace', expectedName: 'Research workspace' },
    });
  } finally {
    f.destroy();
  }
});
test('name conflict preserves the draft and cannot silently clear dirty state', async () => {
  const f = await fixture(),
    dialog = {
      showModal() {},
      querySelector() {
        return null;
      },
      close() {
        throw Error('must stay open');
      },
    };
  try {
    f.auth.accountAction = async () => {
      throw new HttpErrorResponse({ status: 409 });
    };
    f.account.openEditor('profile', dialog);
    f.account.name.set('Draft');
    await f.account.saveName(dialog);
    assert.equal(f.account.name(), 'Draft');
    assert.equal(f.account.dirty(), true);
    assert.match(f.account.error(), /retained/);
    assert.equal(f.notices.length, 0);
  } finally {
    f.destroy();
  }
});
test('setup guard rechecks authoritative eligibility; Settings and Help remain accessible before initialization', async () => {
  const state = signal({
    kind: 'authenticated',
    initialization: { state: 'not_requested', canInitialize: true },
  });
  let checks = 0;
  const auth = {
    state,
    refreshAccount: async () => {
      checks++;
      state.set({
        kind: 'authenticated',
        initialization: { state: 'initialized', canInitialize: false },
      });
    },
  };
  const injector = createEnvironmentInjector(
    [
      { provide: AuthSession, useValue: auth },
      { provide: Router, useValue: { parseUrl: (url) => url, createUrlTree: (p) => p[0] } },
    ],
    Injector.NULL,
  );
  try {
    assert.equal(
      await runInInjectionContext(injector, () => initializationGuard({}, {})),
      '/app/dashboard',
    );
    assert.equal(checks, 1);
    state.set({
      kind: 'authenticated',
      initialization: { state: 'not_requested', canInitialize: true },
    });
    for (const url of ['/app/settings', '/app/help', '/app/account'])
      assert.equal(
        runInInjectionContext(injector, () => journeyGuard({}, { url })),
        true,
      );
    assert.equal(
      runInInjectionContext(injector, () => journeyGuard({}, { url: '/app/dashboard' })),
      '/app/setup',
    );
    auth.refreshAccount = async () => {};
    assert.equal(await runInInjectionContext(injector, () => initializationGuard({}, {})), true);
  } finally {
    injector.destroy();
  }
});
test('help search is literal, case-insensitive, whitespace tolerant and matches all terms', () => {
  assert.equal(helpMatches('Focus breaks resume explicitly', '  BREAKS focus '), true);
  assert.equal(helpMatches('Focus breaks resume explicitly', 'breaks automatic'), false);
  assert.equal(helpMatches('Minutes [5]', '[5]'), true);
  assert.equal(helpMatches('Anything', ''), true);
});
test('shared pager accepts the fixed five-session variant without changing other default sizes', () => {
  const injector = createEnvironmentInjector([Pagination], Injector.NULL);
  try {
    const p = injector.get(Pagination);
    p.total = signal(12);
    p.sizes = signal([5]);
    p.size = signal(5);
    assert.equal(p.pageSize(), 5);
    assert.equal(p.pages(), 3);
    p.page = signal(3);
    assert.equal(p.end(), 12);
  } finally {
    injector.destroy();
  }
});
