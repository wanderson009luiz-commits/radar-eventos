import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (arquivo) => readFileSync(new URL(arquivo, raiz), 'utf8');

test('package.json define type module e os scripts test e test:e2e', () => {
  const pkg = JSON.parse(ler('package.json'));
  assert.equal(pkg.type, 'module');
  assert.match(pkg.scripts.test, /node --test/);
  assert.ok(pkg.scripts['test:e2e']);
});

test('.gitignore ignora node_modules, e2e-prints e _site', () => {
  const gitignore = ler('.gitignore');
  for (const padrao of ['node_modules/', 'e2e-prints/', '_site/']) {
    assert.ok(gitignore.includes(padrao), padrao);
  }
});
