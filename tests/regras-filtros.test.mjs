import test from 'node:test';
import assert from 'node:assert/strict';
import { conteudoProibido, normalizar, palavras, LISTAS } from '../js/regras/filtros.js';

test('normalizar tira acento, caixa e pontuação; não-texto vira vazio', () => {
  assert.equal(normalizar('  Ação Rápida!! '), 'acao rapida');
  assert.equal(normalizar(null), '');
  assert.deepEqual(palavras('Moto-Rock, 2026'), ['moto', 'rock', '2026']);
});

test('moto: derruba só palavra inteira', () => {
  for (const t of ['Motofest 2026', 'Moto Rock Nordeste', 'Encontro de Motociclistas', 'moto clube do Recife']) {
    assert.deepEqual(conteudoProibido(t), { proibido: true, motivo: 'moto' }, t);
  }
  for (const t of ['Encontro Automotivo', 'Motor Show', 'Motorsport Day', 'Feira de Autopeças Automotivas']) {
    assert.deepEqual(conteudoProibido(t), { proibido: false, motivo: null }, t);
  }
});

test('curso: derruba curso e parecidos, poupa concurso e percurso', () => {
  for (const t of ['Curso de Injeção Eletrônica', 'Minicurso de Diagnóstico', 'Turma aberta', 'Treinamento Mercedes', 'Workshop de Scanner', 'Masterclass de Câmbio']) {
    assert.equal(conteudoProibido(t).motivo, 'curso', t);
  }
  for (const t of ['Concurso de Elegância', 'Percurso do Rally', 'Recurso Zero']) {
    assert.equal(conteudoProibido(t).proibido, false, t);
  }
});

test('fora de escopo: caminhão, ônibus, trator, kart', () => {
  for (const t of ['Encontro de Caminhões', 'Truck Fest', 'Expo Trator', 'Copa de Kart', 'Show de Ônibus']) {
    assert.equal(conteudoProibido(t).motivo, 'fora_de_escopo', t);
  }
});

test('moto vence curso, que vence fora de escopo', () => {
  assert.equal(conteudoProibido('Curso de moto').motivo, 'moto');
  assert.equal(conteudoProibido('Curso de caminhão').motivo, 'curso');
});

function mulberry32(semente) {
  let a = semente;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEGURAS = ['encontro', 'carros', 'antigos', 'automotivo', 'motor', 'motorsport', 'show', 'festival', 'drift', 'feira', 'autopecas', 'clube', 'fusca', 'concurso', 'percurso', 'recurso', 'mercedes', 'rally', 'congresso', 'forum'];
const EXIBICAO = { matricula: 'matrícula', matriculas: 'matrículas', formacao: 'formação', capacitacao: 'capacitação', caminhao: 'caminhão', caminhoes: 'caminhões', onibus: 'ônibus', agricola: 'agrícola', agricolas: 'agrícolas' };

test('fuzz: 5.000 nomes seguros nunca são derrubados', () => {
  const rand = mulberry32(2026);
  for (let i = 0; i < 5000; i++) {
    const n = 2 + Math.floor(rand() * 5);
    const nome = Array.from({ length: n }, () => SEGURAS[Math.floor(rand() * SEGURAS.length)]).join(' ');
    assert.equal(conteudoProibido(nome).proibido, false, nome);
  }
});

test('fuzz: 5.000 nomes com uma palavra proibida sempre são derrubados com o motivo certo', () => {
  const rand = mulberry32(67);
  const pares = Object.entries(LISTAS).flatMap(([motivo, lista]) => lista.map((p) => [motivo, p]));
  for (let i = 0; i < 5000; i++) {
    const [motivo, proibida] = pares[Math.floor(rand() * pares.length)];
    const base = Array.from({ length: 1 + Math.floor(rand() * 5) }, () => SEGURAS[Math.floor(rand() * SEGURAS.length)]);
    const exibida = EXIBICAO[proibida] ?? proibida;
    base.splice(Math.floor(rand() * (base.length + 1)), 0, rand() < 0.5 ? exibida.toUpperCase() : exibida);
    const nome = base.join(' ');
    assert.deepEqual(conteudoProibido(nome), { proibido: true, motivo }, nome);
  }
});
