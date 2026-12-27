import test from 'node:test';
import assert from 'node:assert/strict';
import { permitido } from '../supabase/functions/eventos-coleta/robots.js';

const R = `# exemplo
User-agent: *
Disallow: /admin/
Disallow: /busca
Allow: /busca/publica
Disallow: /*.pdf$

User-agent: OutroBot
Disallow: /
`;

test('grupo geral: regra mais longa vence; allow ganha empate; sem regra pode', () => {
  assert.equal(permitido(R, '/eventos/pernambuco'), true);
  assert.equal(permitido(R, '/admin/x'), false);
  assert.equal(permitido(R, '/busca?q=carro'), false);
  assert.equal(permitido(R, '/busca/publica'), true);
  assert.equal(permitido(R, '/a/b.pdf'), false);
  assert.equal(permitido(R, '/a/b.pdf?x=1'), true);
  assert.equal(permitido('User-agent: *\nDisallow: /x\nAllow: /x', '/x'), true);
});

test('grupo com o nome do nosso robô substitui o geral; grupos de outros não valem', () => {
  const r = 'User-agent: *\nDisallow: /\n\nUser-agent: EventReader\nDisallow: /privado';
  assert.equal(permitido(r, '/eventos'), true);
  assert.equal(permitido(r, '/privado/1'), false);
  assert.equal(permitido(R, '/eventos', 'event-reader eventreader/1.0'), true);
});

test('agentes em sequência formam um grupo; "Disallow:" vazio libera tudo', () => {
  assert.equal(permitido('User-agent: a\nUser-agent: *\nDisallow: /y', '/y'), false);
  assert.equal(permitido('User-agent: *\nDisallow:', '/qualquer'), true);
  assert.equal(permitido('', '/qualquer'), true);
  assert.equal(permitido('User-agent: *\nDisallow: /a*/fim', '/abc/fim/mais'), false);
});
