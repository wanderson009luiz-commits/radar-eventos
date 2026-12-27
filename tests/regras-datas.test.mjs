import test from 'node:test';
import assert from 'node:assert/strict';
import { hojeSP, horaSP, somarDias, diaDaSemana, faixaDatas, statusDe, diasAte, rotuloContagem } from '../js/regras/datas.js';

test('horaSP: relógio de São Paulo em 24 h, meia-noite é 00:00', () => {
  assert.equal(horaSP(new Date('2026-11-20T03:00:00Z')), '00:00');
  assert.equal(horaSP(new Date('2026-11-20T18:05:00Z')), '15:05');
});

test('hojeSP: 23:30 em São Paulo ainda é o mesmo dia', () => {
  assert.equal(hojeSP(new Date('2026-11-21T02:30:00Z')), '2026-11-20');
  assert.equal(hojeSP(new Date('2026-11-20T03:00:00Z')), '2026-11-20');
  assert.equal(hojeSP(new Date('2026-11-20T02:59:59Z')), '2026-11-19');
});

test('somarDias: virada de mês, de ano e ano bissexto', () => {
  assert.equal(somarDias('2026-12-30', 3), '2027-01-02');
  assert.equal(somarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
});

test('somarDias e diasAte: ida e volta em 5.000 datas aleatórias', () => {
  let semente = 12345;
  const rand = () => {
    semente = (semente * 1664525 + 1013904223) % 4294967296;
    return semente / 4294967296;
  };
  for (let i = 0; i < 5000; i++) {
    const base = somarDias('2020-01-01', Math.floor(rand() * 3650));
    const n = Math.floor(rand() * 800) - 400;
    const alvo = somarDias(base, n);
    assert.equal(somarDias(alvo, -n), base);
    assert.equal(diasAte(alvo, base), n);
  }
});

test('datas inexistentes ou em formato errado lançam erro', () => {
  assert.throws(() => somarDias('2026-02-30', 1), RangeError);
  assert.throws(() => somarDias('20/11/2026', 1), RangeError);
  assert.throws(() => faixaDatas('2026-13-01', null), RangeError);
});

test('diaDaSemana: 20/11/2026 é sexta', () => {
  assert.equal(diaDaSemana('2026-11-20'), 5);
});

test('faixaDatas: formatos do documento de design', () => {
  assert.equal(faixaDatas('2026-11-20', '2026-11-22'), '20 a 22/11/2026');
  assert.equal(faixaDatas('2026-11-28', '2026-11-29'), '28 e 29/11/2026');
  assert.equal(faixaDatas('2026-11-28', '2026-12-02'), '28/11 a 02/12/2026');
  assert.equal(faixaDatas('2026-12-30', '2027-01-02'), '30/12/2026 a 02/01/2027');
  assert.equal(faixaDatas('2026-11-26', null), '26/11/2026');
  assert.equal(faixaDatas('2026-11-26', '2026-11-26'), '26/11/2026');
});

test('statusDe com hoje = 2026-11-20', () => {
  const h = '2026-11-20';
  assert.equal(statusDe({ data_inicio: '2026-11-20', data_fim: '2026-11-22' }, h), 'acontecendo');
  assert.equal(statusDe({ data_inicio: '2026-11-28', data_fim: '2026-11-29' }, h), 'futuro');
  assert.equal(statusDe({ data_inicio: '2026-11-18', data_fim: '2026-11-19' }, h), 'passou');
  assert.equal(statusDe({ data_inicio: '2026-11-20', data_fim: null }, h), 'acontecendo');
  assert.equal(statusDe({ data_inicio: '2026-11-19', data_fim: null }, h), 'passou');
  assert.equal(statusDe({ data_inicio: '2026-11-28', situacao_manual: 'cancelado' }, h), 'cancelado');
  assert.equal(statusDe({ data_inicio: '2026-11-28', situacao_manual: 'adiado' }, h), 'adiado');
  assert.equal(statusDe({ data_inicio: null, situacao_manual: 'sem_data' }, h), 'sem_data');
});

test('rotuloContagem', () => {
  const h = '2026-11-20';
  assert.equal(rotuloContagem({ data_inicio: '2026-11-20', data_fim: '2026-11-22' }, h), 'hoje');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-19', data_fim: '2026-11-22' }, h), 'acontecendo agora');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-21', data_fim: null }, h), 'amanhã');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-28', data_fim: '2026-11-29' }, h), 'faltam 8 dias');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-10', data_fim: '2026-11-12' }, h), '');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-28', situacao_manual: 'cancelado' }, h), '');
  assert.equal(diasAte('2026-11-28', h), 8);
});
