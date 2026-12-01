const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

test('frontend defaults use localhost:4200 and the canonical authenticated proxy', () => {
  const { scripts } = require('../../package.json');
  for (const key of ['start', 'start:auth'])
    assert.equal(
      scripts[key],
      'ng serve --host localhost --port 4200 --proxy-config proxy.auth.cjs',
    );
  const prior = process.env.PHDQ_AUTH_PROXY_TARGET;
  delete process.env.PHDQ_AUTH_PROXY_TARGET;
  try {
    const proxy = require('../../proxy.auth.cjs')['/api/**'];
    assert.equal(proxy.target, 'http://127.0.0.1:3000');
    assert.equal(proxy.changeOrigin, false);
  } finally {
    if (prior === undefined) delete process.env.PHDQ_AUTH_PROXY_TARGET;
    else process.env.PHDQ_AUTH_PROXY_TARGET = prior;
  }
});

test('obsolete legacy proxy and container startup are absent', () => {
  assert.equal(fs.existsSync(path.join(root, 'proxy.conf.json')), false);
  assert.equal(fs.existsSync(path.join(root, 'Dockerfile')), false);
});

test('frontend build context excludes private configuration and recovery files', () => {
  const exclusions = fs.readFileSync(path.join(root, '.dockerignore'), 'utf8').split(/\r?\n/);
  for (const pattern of [
    '.artifacts',
    'backups',
    'dump',
    '**/.env.*',
    '**/*.bson',
    '**/*.key',
    '**/*.pqrec',
    '**/*.private.*',
  ])
    assert.ok(exclusions.includes(pattern));
});
