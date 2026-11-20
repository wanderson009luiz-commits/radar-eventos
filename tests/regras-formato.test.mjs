import test from 'node:test';
import assert from 'node:assert/strict';
import { brl, cidadeUf, instagramUrl, linkSeguro, horarioTexto } from '../js/regras/formato.js';

test('brl', () => {
  assert.equal(brl(44.5), 'R$ 44,50');
  assert.equal(brl(1234.5), 'R$ 1.234,50');
  assert.equal(brl(null), '—');
});

test('cidadeUf: Brasil, cidade a confirmar e exterior', () => {
  assert.equal(cidadeUf({ cidade: 'Olinda', uf: 'PE', pais: 'BR' }), 'Olinda-PE');
  assert.equal(cidadeUf({ cidade: null, uf: 'PE', pais: 'BR' }), 'PE (cidade a confirmar)');
  assert.equal(cidadeUf({ cidade: 'Stuttgart', uf: null, pais: 'DE' }), 'Stuttgart, DE');
});

test('instagram e links seguros', () => {
  assert.equal(instagramUrl('@rota67alenda'), 'https://www.instagram.com/rota67alenda/');
  assert.equal(instagramUrl('com espaço'), null);
  assert.equal(linkSeguro('https://wa.me/5581999999999'), 'https://wa.me/5581999999999');
  assert.equal(linkSeguro('javascript:alert(1)'), null);
  assert.equal(linkSeguro('http://exemplo.com'), null);
});

test('horarioTexto', () => {
  assert.equal(horarioTexto({ hora_inicio: '11:00', hora_fim: '20:00' }), '11h às 20h');
  assert.equal(horarioTexto({ hora_inicio: '09:30', hora_fim: '13:00' }), '9h30 às 13h');
  assert.equal(horarioTexto({ hora_inicio: '11:00:00', hora_fim: '20:00:00' }), '11h às 20h');
  assert.equal(horarioTexto({ hora_inicio: null, hora_fim: null, obs_horario: 'noite' }), 'noite');
  assert.equal(horarioTexto({}), '');
});
