import test from 'node:test';
import assert from 'node:assert/strict';
import { conteudoProibido, LISTAS } from '../js/regras/filtros.js';
import { avaliar, barreira } from '../supabase/functions/eventos-coleta/relevancia.js';
import { SIM, PROIBIDOS, NAO } from './relevancia-corpus.mjs';

const linha = (t, r, a) => `${t}${r ? ` // ${r}` : ''} -> ${a.aceito ? 'ACEITOU' : 'recusou'} (${a.motivo}; ${a.categoria}; ${a.pontos})`;

test('corpus tem 150 casos ou mais', (t) => {
  const total = SIM.length + PROIBIDOS.length + NAO.length;
  t.diagnostic(`casos: ${total} (sim ${SIM.length}, proibidos ${PROIBIDOS.length}, não ${NAO.length})`);
  assert.ok(total >= 150);
});

test('SIM: entra, com a categoria certa', (t) => {
  const erros = [];
  for (const [categoria, titulo, resumo] of SIM) {
    const a = avaliar(titulo, resumo);
    if (!a.aceito || a.categoria !== categoria) erros.push(linha(titulo, resumo, a));
  }
  t.diagnostic(`acertos ${SIM.length - erros.length}/${SIM.length}`);
  assert.deepEqual(erros, []);
});

test('PROIBIDOS: moto, curso, caminhão, ônibus, trator e kart não entram, com o motivo certo', (t) => {
  const erros = [];
  for (const [motivo, titulo, resumo] of PROIBIDOS) {
    const a = avaliar(titulo, resumo);
    if (a.aceito || a.motivo !== motivo) erros.push(linha(titulo, resumo, a));
  }
  t.diagnostic(`acertos ${PROIBIDOS.length - erros.length}/${PROIBIDOS.length}`);
  assert.deepEqual(erros, []);
});

test('NAO: o resto do lixo não entra', (t) => {
  const erros = [];
  for (const [titulo, resumo] of NAO) {
    const a = avaliar(titulo, resumo);
    if (a.aceito) erros.push(linha(titulo, resumo, a));
  }
  t.diagnostic(`acertos ${NAO.length - erros.length}/${NAO.length}`);
  assert.deepEqual(erros, []);
});

test('toda palavra da barreira atual continua barrada, mesmo num título perfeito', () => {
  for (const [motivo, lista] of Object.entries(LISTAS)) {
    for (const palavra of lista) {
      const nome = `Encontro de carros antigos ${palavra}`;
      assert.equal(conteudoProibido(nome).proibido, true, nome);
      const a = avaliar(nome);
      assert.deepEqual([a.aceito, a.motivo, a.categoria], [false, motivo, null], nome);
    }
  }
});

test('entrada estranha não estoura e o formato é sempre o mesmo', () => {
  for (const [t, r] of [[''], [null], [undefined], [123, {}], ['   ', '   '], ['x'.repeat(100000)], ['Encontro de carros antigos '.repeat(5000)], ['🚗🚗🚗']]) {
    const a = avaliar(t, r);
    assert.deepEqual(Object.keys(a).sort(), ['aceito', 'categoria', 'motivo', 'pontos']);
    assert.equal(typeof a.aceito, 'boolean');
    assert.ok(Number.isFinite(a.pontos));
    assert.equal(typeof a.motivo, 'string');
    if (!a.aceito) assert.equal(a.categoria, null);
  }
});

test('título com os dois sinais vale mais que sinal só no resumo', () => {
  const forte = avaliar('12º Encontro de Carros Antigos');
  const fraco = avaliar('Programação de domingo', 'Encontro de carros antigos a partir das 9h');
  assert.ok(forte.aceito && fraco.aceito);
  assert.ok(forte.pontos > fraco.pontos, `${forte.pontos} > ${fraco.pontos}`);
});

test('palavra proibida no fim de um resumo enorme ainda barra', () => {
  assert.equal(avaliar('Encontro de carros antigos', 'x '.repeat(20000) + 'motos').motivo, 'moto');
});

test('carro genérico com "festa/show/evento" solto não é evento de carro', () => {
  const lixo = [
    'Carro cai em buraco durante festa na cidade', 'Carro é a principal atração da festa de aniversário da empresa',
    'Fiat promove festa para clientes', 'Motorista de carro é detido em festival', 'Encontro de carros é alvo de operação policial',
    'Moradores reclamam de barulho de encontro de carros', 'Dois carros batem perto do local do evento',
    'Festa de Ano Novo: onde deixar o carro', 'Show da virada muda circulação de carros na orla',
    'Fiéis levam carros para celebração em festa', 'Homem vive em carro há um ano e ganha festa',
    'Campeonato de futebol arrecada dinheiro para comprar carro', 'Polícia encerra encontro de carros rebaixados',
  ];
  assert.deepEqual(lixo.filter((t) => avaliar(t).aceito), []);
});

test('palavra de artigo não derruba encontro claro; marca + day/fest entra', () => {
  const bons = [
    'Encontro de carros antigos com ingresso a preço popular', 'Encontro de carros antigos: saiba preço e como participar',
    'Salão do Automóvel: saiba preços dos ingressos', 'Porsche Day em Recife', 'BMW Fest Nordeste', 'Festa do carro antigo em Bezerros',
    'Evento de carros no Shopping Guararapes', 'Arrancada de carros em Caruaru', 'Encontro da Antigos Pernambuco em Boa Viagem',
    'Mercedes-Benz Day reúne clube de donos', 'Encontro de Opalas em Pedro II',
  ];
  assert.deepEqual(bons.filter((t) => !avaliar(t).aceito), []);
});

test('fonte que só publica carro: nome sem "carro" entra, mas os vetos continuam', () => {
  const fonte = { fonteDeCarro: true };
  for (const t of ['ROTA 67 Festival', 'Último Encontro do Ano (Os Cabas)', 'Caruaru Retrô', 'Carros Antigos na Lagoa do Araçá']) {
    assert.ok(avaliar(t, '', fonte).aceito, t);
  }
  assert.equal(avaliar('Moto Encontro', '', fonte).motivo, 'moto');
  assert.equal(avaliar('Encontro do Sertão', 'Inclui workshop de funilaria', fonte).motivo, 'curso');
  assert.equal(avaliar('Encontro de Caminhões', '', fonte).motivo, 'fora_de_escopo');
  assert.equal(avaliar('Leilão de relíquias', '', fonte).motivo, 'venda');
});

test('barreira exportada: não derruba food truck nem Turma do Fusca, e continua derrubando moto e curso', () => {
  for (const t of ['Encontro de antigos com food truck', 'Turma do Fusca', 'Perto do terminal de ônibus']) assert.equal(barreira(t).proibido, false, t);
  assert.equal(barreira('Curso de funilaria').motivo, 'curso');
  assert.equal(barreira('Vai ter moto também').motivo, 'moto');
  assert.equal(barreira('Campeonato de automobilismo').motivo, 'fora_de_escopo');
  assert.equal(barreira('Encontro de carros antigos', 'a história do automobilismo').proibido, false);
  assert.equal(barreira('Encontro de carros antigos', 'haverá caminhões').motivo, 'fora_de_escopo');
  assert.equal(avaliar('5º Encontro de Carros Antigos da Bacia Leiteira', 'história do automobilismo').aceito, true);
});

test('motorhome, kart e trilhão de moto ficam fora; jeep e carro passam', () => {
  for (const [titulo, motivo] of [
    ['2º Encontro Nacional de Motorhomes de Ilhéus', 'fora_de_escopo'], ['1º FIA Karting Arrive and Drive', 'fora_de_escopo'],
    ['13º Trilhão das Férias em Beberibe', 'moto'], ['Encontro de trilheiros do sertão', 'moto'],
  ]) assert.equal(avaliar(titulo, '', { fonteDeCarro: true }).motivo, motivo, titulo);
  for (const titulo of ['Trilhão de Jeep 4x4 em Gravatá', '18º Rachão dos Amigos no Autódromo da Paraíba', 'Expedição Bela Cruz 4x4']) {
    assert.equal(avaliar(titulo, '', { fonteDeCarro: true }).aceito, true, titulo);
  }
});
