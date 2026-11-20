import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const ler = (arquivo) => readFileSync(join(raiz, arquivo), 'utf8');
const yml = ler('.github/workflows/pages.yml');

test('o job publicar só roda depois do job testes', () => {
  assert.match(yml, /\n {2}testes:\n/);
  assert.match(yml, /\n {2}publicar:\n[\s\S]*?needs: testes/);
});

test('os testes rodam npm test e o ponta a ponta antes de publicar', () => {
  const testes = yml.split('\n  publicar:')[0];
  assert.match(testes, /npm ci/);
  assert.match(testes, /run: npm test/);
  assert.match(testes, /playwright-core install --with-deps chromium/);
  assert.match(testes, /run: npm run test:e2e/);
});

test('o site publicado leva só os arquivos do app', () => {
  const copia = /cp -r ([^\n]+?) _site\//.exec(yml);
  assert.ok(copia, 'comando cp não encontrado');
  const itens = copia[1].split(/\s+/).sort();
  assert.deepEqual(itens, ['.nojekyll', 'apple-touch-icon.png', 'css', 'fonts', 'google-retorno.html', 'icon-192.png', 'icon-512.png', 'icon.svg', 'index.html', 'js', 'manifest.webmanifest']);
  for (const proibido of ['tests', 'supabase', 'docs', 'node_modules', 'scripts', 'e2e-prints', 'package.json']) assert.ok(!itens.includes(proibido), proibido);
});

test('o carimbo de versão troca ?v=dev e VERSAO e confere o resultado', () => {
  assert.match(yml, /V="\$\{GITHUB_SHA::7\}"/);
  assert.match(yml, /sed -i "s\/\?v=dev\/\?v=\$V\/g"/);
  assert.match(yml, /sed -i "s\/\?v=dev\/\?v=\$V\/g" _site\/index\.html _site\/google-retorno\.html/, 'a página de retorno do Google também leva o carimbo');
  assert.match(yml, /grep -q "\?v=\$V" _site\/google-retorno\.html/);
  assert.match(yml, /_site\/index\.html _site\/google-retorno\.html _site\/css _site\/js/, 'a conferência final olha a página de retorno');
  assert.match(yml, /sed -i "s\/const VERSAO = 'dev';\/const VERSAO = '\$V';\/" _site\/js\/app\.js/);
  assert.match(yml, /grep -q "const VERSAO = '\$V';" _site\/js\/app\.js/);
  assert.match(yml, /! grep -rn "\?v=dev\\\|VERSAO = 'dev'"/);
});

function arquivosJs(pasta) {
  return readdirSync(join(raiz, pasta), { recursive: true })
    .filter((f) => f.endsWith('.js') && !f.split(/[\\/]/).includes('vendor'))
    .map((f) => join(pasta, f));
}

test('todo import local do site leva ?v=dev, para o carimbo cobrir o grafo inteiro', () => {
  const arquivos = arquivosJs('js');
  assert.ok(arquivos.length >= 10, 'poucos arquivos encontrados');
  for (const arquivo of arquivos) {
    for (const m of ler(arquivo).matchAll(/\bfrom\s+'(\.[^']+)'/g)) {
      assert.ok(m[1].endsWith('?v=dev'), `${relative(raiz, join(raiz, arquivo))}: import sem carimbo: ${m[1]}`);
    }
  }
});

test('o app.js declara a versão como dev para o deploy trocar pelo commit', () => {
  assert.match(ler('js/app.js'), /const VERSAO = 'dev';/);
});
