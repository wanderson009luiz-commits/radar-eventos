import test from 'node:test';
import assert from 'node:assert/strict';
import { linksDeBusca, TEMAS } from '../js/regras/busca.js';

test('linksDeBusca: um link https por rede, com o texto certo na pesquisa', () => {
  const links = linksDeBusca('  carros   antigos & drift #1 ');
  assert.deepEqual(links.map((l) => l.rede), ['Google', 'Notícias', 'Facebook', 'Instagram', 'X']);
  assert.deepEqual(links.map((l) => new URL(l.url).hostname), ['www.google.com', 'news.google.com', 'www.facebook.com', 'www.instagram.com', 'x.com']);
  for (const { url } of links) {
    assert.equal(new URL(url).protocol, 'https:');
    assert.equal(new URL(url).searchParams.get('q'), 'carros antigos & drift #1');
  }
});

test('linksDeBusca: texto vazio não gera link; texto gigante com emoji é cortado sem estourar', () => {
  assert.deepEqual(linksDeBusca('   '), []);
  assert.deepEqual(linksDeBusca(null), []);
  assert.deepEqual(linksDeBusca(undefined), []);
  const longo = linksDeBusca(`a${'🚗'.repeat(200)}`);
  assert.equal(new URL(longo[0].url).searchParams.get('q'), `a${'🚗'.repeat(119)}`);
});

test('TEMAS: os assuntos prontos têm nome único e geram os 5 links', () => {
  assert.equal(new Set(TEMAS.map(([nome]) => nome)).size, TEMAS.length);
  for (const [, texto] of TEMAS) assert.equal(linksDeBusca(texto).length, 5);
});
