const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { URL, URLSearchParams } = require('node:url');
const ts = require('typescript');
const rx = require('rxjs');
const root = path.resolve(__dirname, '../..');
function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    URL,
    URLSearchParams,
    require: (name) => {
      if (dependencies[name]) return dependencies[name];
      throw Error('Unexpected dependency ' + name);
    },
  });
  return exports;
}
test('resource URLs/providers use parsing only and reject unsafe external-link schemes', () => {
  const { safeResourceUrl, detectedProvider } = load(
    'src/app/features/resources/resource.models.ts',
  );
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,unsafe',
    'file:///private',
    'https://user:password@example.test',
    'not a URL',
  ])
    assert.equal(safeResourceUrl(url), null);
  assert.equal(
    safeResourceUrl('https://example.test/Path?x=1#Evidence'),
    'https://example.test/Path?x=1#Evidence',
  );
  assert.equal(detectedProvider('https://chatgpt.com/c/test'), 'ChatGPT');
  assert.equal(detectedProvider('https://claude.ai/chat/test'), 'Claude');
  assert.equal(detectedProvider('https://chatgpt.com.attacker.test/c/test'), 'Website');
});
test('resource facade uses bounded server pages, scoped requests, exact version/proof contracts and disposable private caches', async () => {
  const Api = Symbol('Api'),
    Auth = Symbol('Auth'),
    Destroy = Symbol('Destroy');
  const changes = new rx.Subject(),
    requests = [],
    callbacks = [];
  const category = (id) => ({ id, name: id, archivedAt: null });
  const api = {
    get: (url) => {
      requests.push(['GET', url]);
      if (url.startsWith('resource-categories'))
        return rx.of({
          revision: 8,
          items: [category(url.includes('page=2') ? 'second' : 'first')],
          pagination: { page: url.includes('page=2') ? 2 : 1, hasNext: !url.includes('page=2') },
        });
      return rx.of({ items: [], pagination: { page: 1, pageSize: 5, total: 0 } });
    },
    change: (...args) => {
      requests.push(args);
      return rx.of({});
    },
  };
  const signal = (initial) => {
    let value = initial;
    const result = () => value;
    result.set = (next) => (value = next);
    result.update = (work) => (value = work(value));
    return result;
  };
  const { ResourceData } = load('src/app/features/resources/resource-data.ts', {
    '@angular/core': {
      Injectable: () => (target) => target,
      DestroyRef: Destroy,
      signal,
      inject: (token) =>
        token === Api
          ? api
          : token === Auth
            ? { researchChanged: changes }
            : { onDestroy: (callback) => callbacks.push(callback) },
    },
    '../../core/services/research-api': { ResearchApi: Api },
    '../../core/auth/auth-session': { AuthSession: Auth },
    rxjs: rx,
  });
  const data = new ResourceData();
  const categories = await rx.firstValueFrom(data.loadCategories());
  assert.equal(categories.length, 2);
  assert.equal(data.categoryRevision(), 8);
  await rx.firstValueFrom(data.loadCategories());
  assert.equal(requests.length, 3);
  assert.equal(
    requests.filter((r) => r[0] === 'POST' && r[1] === 'resource-categories/initialize').length,
    1,
  );
  await rx.firstValueFrom(
    data.list({ categoryId: '', provider: '', search: 'A&B', page: 2, pageSize: 5 }),
  );
  assert.match(requests.at(-1)[1], /search=A%26B/);
  assert.doesNotMatch(requests.at(-1)[1], /categoryId|provider|workspaceId/);
  await rx.firstValueFrom(data.byTarget({ targetType: 'task', targetRef: '2026-12-06:read' }, 2));
  assert.match(requests.at(-1)[1], /2026-12-06%3Aread\?pageSize=5&page=2/);
  await rx.firstValueFrom(data.links('resource', 'goal', 3));
  assert.match(requests.at(-1)[1], /targetType=goal&pageSize=5&page=3/);
  const preview = { revision: 8, digest: 'proof', editVersion: 'authoritative-version' };
  await rx.firstValueFrom(data.delete({ id: 'resource', editVersion: 'older-version' }, preview));
  assert.equal(requests.at(-1)[3], preview.editVersion);
  assert.equal(requests.at(-1)[2].digest, 'proof');
  assert.equal(requests.at(-1)[2].confirmation, 'DELETE RESOURCE');
  changes.next();
  assert.equal(data.revision(), 1);
  await rx.firstValueFrom(data.loadCategories());
  callbacks.forEach((callback) => callback());
  assert.equal(data.categories().length, 0);
  assert.equal(changes.observers.length, 0);
});
test('toolkit and downloadable examples keep resources optional and prohibit invented URLs', () => {
  const prompts = fs.readFileSync(
    path.join(root, 'src/app/features/help/planning-prompts.ts'),
    'utf8',
  );
  assert.match(prompts, /NEVER invent resource URLs/);
  assert.match(prompts, /objective:N/);
  assert.match(prompts, /resourceResolutions, revision or digest/);
  const legacy = JSON.parse(
    fs.readFileSync(path.join(root, 'public/help/examples/weekly-plan.v1.example.json'), 'utf8'),
  );
  const extension = JSON.parse(
    fs.readFileSync(
      path.join(root, 'public/help/examples/weekly-plan.resources.v1.example.json'),
      'utf8',
    ),
  );
  assert.equal(extension.resourceImport.resources.length, 2);
  assert.equal(extension.resourceImport.links.goals[0].goalId, 'objective:0');
  for (const task of extension.tasks) {
    assert.ok(['low', 'medium', 'high'].includes(task.priority));
    assert.equal(typeof task.isOptional, 'boolean');
    assert.equal(typeof task.deliverable, 'string');
  }
  delete extension.resourceImport;
  extension.notes = legacy.notes;
  assert.deepEqual(extension, legacy);
});
