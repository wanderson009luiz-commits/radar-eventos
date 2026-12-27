import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extrairDatas, extrairLocal, detectarRecorrencia } from '../supabase/functions/eventos-coleta/extrair.js';

// Referências de calendário usadas abaixo: 26/12/2026 é sábado; 01/01/2027 é sexta; 01/01/2028 é sábado.
const HOJE = '2026-12-26';

/** [texto, publicadoEm, inicio, fim, confianca?] ; inicio null = o resultado inteiro tem de ser null. */
function casos(lista) {
  for (const [texto, pub, inicio, fim = null, confianca] of lista) {
    const r = extrairDatas(texto, pub);
    const rotulo = `${JSON.stringify(texto)} (pub ${pub}) -> ${JSON.stringify(r)}`;
    if (inicio === null) { assert.equal(r, null, rotulo); continue; }
    assert.ok(r, rotulo);
    assert.equal(r.inicio, inicio, rotulo);
    assert.equal(r.fim, fim, rotulo);
    if (confianca) assert.equal(r.confianca, confianca, rotulo);
  }
}

test('casos do pedido', () => {
  casos([
    ['14 e 15 de março', HOJE, '2027-03-14', '2027-03-15', 'media'],
    ['de 27 a 30/05', HOJE, '2027-05-27', '2027-05-30', 'media'],
    ['neste sábado (12)', '2026-12-07', '2026-12-12', null, 'alta'],
    ['próximo domingo', '2026-12-21', '2026-12-27', null, 'media'],
    ['12 de abril de 2027', HOJE, '2027-04-12', null, 'alta'],
    ['dias 3, 4 e 5 de junho', HOJE, '2027-06-03', '2027-06-05', 'media'],
    ['30/12 a 2/1', '2026-12-20', '2026-12-30', '2027-01-02', 'media'],
    ['em abril', HOJE, null],
    ['todo 2º domingo do mês', HOJE, null],
  ]);
});

test('formatos de faixa e de lista', () => {
  casos([
    ['entre os dias 12 e 14 de março', HOJE, '2027-03-12', '2027-03-14'],
    ['entre 12 e 14/03', HOJE, '2027-03-12', '2027-03-14'],
    ['12 a 14 de março de 2027', HOJE, '2027-03-12', '2027-03-14', 'alta'],
    ['de 10 ao dia 12 de abril', HOJE, '2027-04-10', '2027-04-12'],
    ['do dia 30 de abril ao dia 2 de maio', HOJE, '2027-04-30', '2027-05-02'],
    ['de 30 de abril até 2 de maio de 2027', HOJE, '2027-04-30', '2027-05-02', 'alta'],
    ['28 a 2 de março', HOJE, '2027-02-28', '2027-03-02'],
    ['Começa no dia 13 de março e vai até o dia 15', HOJE, '2027-03-13', '2027-03-15'],
    ['14/15 de março', HOJE, '2027-03-14', '2027-03-15'],
    ['Março, dias 14 e 15', HOJE, '2027-03-14', '2027-03-15'],
    ['DIAS 14 E 15 DE MARÇO', HOJE, '2027-03-14', '2027-03-15'],
    ['14 e 15 de Marco', HOJE, '2027-03-14', '2027-03-15'],
    ['14 e 15\nde março', HOJE, '2027-03-14', '2027-03-15'],
    ['1º de maio', HOJE, '2027-05-01'],
    ['1° de maio de 2027', HOJE, '2027-05-01', null, 'alta'],
    ['14.03.2027', HOJE, '2027-03-14', null, 'alta'],
    ['14-03-2027', HOJE, '2027-03-14', null, 'alta'],
    ['2027-03-14', HOJE, '2027-03-14', null, 'alta'],
    ['14/03/27', HOJE, '2027-03-14', null, 'alta'],
    ['15 MAR 2027', HOJE, '2027-03-15', null, 'alta'],
    ['15/mar', HOJE, '2027-03-15'],
    ['10/04/2027 a 12/04/2027', HOJE, '2027-04-10', '2027-04-12', 'alta'],
  ]);
});

test('dia da semana confere o número', () => {
  casos([
    ['sexta-feira (19) a domingo (21) de março', HOJE, '2027-03-19', '2027-03-21', 'alta'],
    ['sábado (13) e domingo (14) de março', HOJE, '2027-03-13', '2027-03-14', 'alta'],
    ['de sexta a domingo, de 19 a 21 de março', HOJE, '2027-03-19', '2027-03-21', 'alta'],
    ['sábado e domingo, dias 13 e 14 de março', HOJE, '2027-03-13', '2027-03-14', 'alta'],
    ['13 e 14 de março, sábado e domingo', HOJE, '2027-03-13', '2027-03-14', 'alta'],
    ['14 (sábado) e 15 (domingo) de março de 2026', '2026-01-10', '2026-03-14', '2026-03-15', 'alta'],
    ['sexta-feira, 19, a domingo, 21 de março', HOJE, '2027-03-19', '2027-03-21', 'alta'],
    ['Dia 27 de dezembro (domingo)', HOJE, '2026-12-27', null, 'alta'],
    ['27/12 (domingo)', HOJE, '2026-12-27', null, 'alta'],
    ['Neste domingo, dia 27', '2026-12-21', '2026-12-27', null, 'alta'],
    ['sábado (19) e domingo (20)', '2026-12-14', '2026-12-19', '2026-12-20', 'alta'],
    // ano escrito e dia da semana errado: vale a data, com confiança baixa (15/03/2027 é segunda)
    ['sábado, 15 de março de 2027', HOJE, '2027-03-15', null, 'baixa'],
    // sem mês e sem bater com a semana: não chuta (12/12/2026 é sábado, não domingo)
    ['neste domingo (12)', '2026-12-07', null],
    ['sábado (13)', '2026-12-07', null],
  ]);
});

test('virada de ano', () => {
  casos([
    ['30/12 a 2/1', '2027-01-01', '2026-12-30', '2027-01-02'], // em andamento
    ['30/12 a 2/1', '2027-01-05', null], // acabou de passar: ambíguo
    ['30 de dezembro de 2026 a 2 de janeiro de 2027', HOJE, '2026-12-30', '2027-01-02', 'alta'],
    ['de 30 de dezembro a 2 de janeiro de 2027', HOJE, '2026-12-30', '2027-01-02', 'alta'],
    ['30/12/2026 a 02/01', HOJE, '2026-12-30', '2027-01-02'],
    ['30/12 a 2/1/2027', HOJE, '2026-12-30', '2027-01-02'],
    ['10 de janeiro', '2026-12-20', '2027-01-10', null, 'media'],
    ['neste sábado (2)', '2026-12-28', '2027-01-02', null, 'alta'],
  ]);
});

test('ano ausente: próxima ocorrência depois da publicação', () => {
  casos([
    ['12 de abril', '2026-01-10', '2026-04-12'],
    ['12 de abril', HOJE, '2027-04-12'],
    ['26 de dezembro, encontro de carros', HOJE, '2026-12-26'],
    ['14 de março do ano que vem', '2026-03-01', '2027-03-14'],
    ['14 de março deste ano', '2026-01-05', '2026-03-14'],
  ]);
});

test('datas que já passaram', () => {
  casos([
    ['sábado, 14 de março', '2026-03-20', '2026-03-14', null, 'alta'],
    ['O encontro reuniu 200 carros no dia 14 de março', '2026-03-20', '2026-03-14', null, 'media'],
    ['O encontro aconteceu no último sábado (19)', '2026-12-22', '2026-12-19', null, 'alta'],
    ['O encontro aconteceu neste sábado (19)', '2026-12-22', '2026-12-19', null, 'alta'],
    ['A feira foi realizada neste sábado', '2026-12-27', '2026-12-26', null, 'media'],
    ['O festival foi realizado em 14 de março de 2025', HOJE, '2025-03-14'],
    ['14 de março', '2026-03-20', null], // sem pista: passado ou ano que vem?
    ['O encontro será realizado em 14 de março', '2026-03-20', null], // passou há 6 dias: fonte contraditória
    ['O encontro será realizado em 14 de março', '2026-04-13', '2027-03-14', null, 'baixa'],
  ]);
});

test('2028 é bissexto e datas que não existem', () => {
  casos([
    ['29 de fevereiro de 2028', HOJE, '2028-02-29', null, 'alta'],
    ['29/02', '2027-12-01', '2028-02-29'],
    ['28 e 29 de fevereiro', '2027-12-01', '2028-02-28', '2028-02-29'],
    ['de 28 de fevereiro a 1º de março de 2028', HOJE, '2028-02-28', '2028-03-01'],
    ['29/02', '2026-01-10', null], // próximo 29/02 a mais de um ano
    ['29/02/2027', HOJE, null],
    ['31/04', HOJE, null],
    ['31/04/2027', HOJE, null],
    ['31 de abril de 2027', HOJE, null],
    ['de 30 a 31 de abril', HOJE, null],
    ['32 de maio', HOJE, null],
    ['0 de maio', HOJE, null],
    ['15/13/2027', HOJE, null],
    ['de 30 a 27 de março', HOJE, null],
  ]);
});

test('sem dia não há data', () => {
  casos([
    ['em abril de 2027', HOJE, null],
    ['abril/2027', HOJE, null],
    ['04/2027', HOJE, null],
    ['no mês de maio', HOJE, null],
    ['Encontro de carros antigos em Gravatá', HOJE, null],
    ['2º Fórum Estadual Automotivo de Pernambuco', HOJE, null],
    ['XXI Encontro de Veículos Antigos, a 15ª edição', HOJE, null],
    ['No Natal e no São João tem encontro', HOJE, null],
    ['Automec 2027', HOJE, null],
  ]);
});

test('recorrência não vira data', () => {
  for (const t of [
    'todo 2º domingo do mês', 'Todo primeiro sábado do mês, das 9h às 13h', 'aos domingos', 'toda quinta-feira',
    'no 2º domingo de cada mês', 'sempre no último sábado do mês', 'todos os sábados', 'todo dia 15',
    'O primeiro e terceiro sábado de cada mês', 'Encontro semanal da equipe',
  ]) {
    assert.equal(extrairDatas(t, HOJE), null, t);
    assert.ok(detectarRecorrencia(t)?.trecho, `recorrência não marcada: ${t}`);
  }
  assert.equal(detectarRecorrencia('Encontro dia 14 de março'), null);
  casos([['O encontro acontece todo 2º domingo; o próximo será no dia 10 de janeiro', HOJE, '2027-01-10']]);
});

test('enésimo dia da semana de um mês nomeado', () => {
  casos([
    ['no 2º domingo de março', HOJE, '2027-03-14', null, 'media'],
    ['no último sábado de abril de 2027', HOJE, '2027-04-24', null, 'media'],
    ['na primeira sexta-feira de janeiro', HOJE, '2027-01-01'],
  ]);
});

test('relativos sem número', () => {
  casos([
    ['neste sábado', '2026-12-21', '2026-12-26', null, 'media'],
    ['neste sábado', '2026-12-26', '2026-12-26'],
    ['neste sábado e domingo', '2026-12-21', '2026-12-26', '2026-12-27', 'media'],
    ['de quinta a domingo desta semana, neste fim de semana', '2026-12-21', '2026-12-24', '2026-12-27'],
    ['neste fim de semana', '2026-12-21', '2026-12-26', '2026-12-27', 'baixa'],
    ['próximo domingo', HOJE, '2026-12-27', null, 'baixa'], // dito num sábado: amanhã ou daqui a 8 dias?
    ['próximo domingo', '2026-12-27', '2027-01-03', null, 'baixa'],
    ['No sábado, o clube abre as portas', '2026-12-21', '2026-12-26', null, 'baixa'],
    ['É amanhã!', HOJE, '2026-12-27', null, 'baixa'],
    ['Hoje em dia os carros híbridos são comuns', HOJE, null],
    ['neste sábado', null, null],
    ['um carro de segunda mão', HOJE, null],
  ]);
});

test('só o número do dia', () => {
  casos([
    ['no dia 14', HOJE, '2027-01-14', null, 'baixa'],
    ['no dia 9 do próximo mês', HOJE, '2027-01-09', null, 'media'],
    ['19 e 20 deste mês', '2026-12-01', '2026-12-19', '2026-12-20', 'media'],
    ['no dia 14', '2026-12-20', null], // 14 foi há 6 dias: pode ser passado
    ['são 14 e 15', HOJE, null], // número solto não é dia
  ]);
});

test('data de publicação não é data do evento', () => {
  casos([
    ['Publicado em 20/12/2026 às 10h32. O encontro será no dia 10 de janeiro, em Caruaru.', '2026-12-20', '2027-01-10'],
    ['Atualizado em 20/12/2026. Encontro de carros em 10/01/2027.', '2026-12-20', '2027-01-10', null, 'alta'],
    ['20/12/2026 10h32 Encontro de carros antigos neste domingo (27)', '2026-12-20', '2026-12-27'],
    ['Por Redação - 20/12/2026', '2026-12-20', null],
    ['20/12/2026 - 10h32', '2026-12-20', null],
    ['20 de dezembro de 2026, 14h07', '2026-12-20', null],
    ['Caruaru, 20 de dezembro de 2026.', '2026-12-20', null],
    ['Postado: 20/12/2026\n\nVeja como foi.', '2026-12-20', null],
  ]);
});

test('prazo, venda e história não são o evento', () => {
  casos([
    ['Inscrições até 10 de janeiro. O encontro será em 14 de março.', HOJE, '2027-03-14'],
    ['Inscrições abertas até 10/01', HOJE, null],
    ['As inscrições para o encontro vão até 10 de março', HOJE, null],
    ['As inscrições do encontro abrem dia 10 de março', HOJE, null],
    ['Ingressos à venda a partir de 5 de março; o festival acontece nos dias 14 e 15 de março', '2027-01-10', '2027-03-14', '2027-03-15'],
    ['O clube, fundado em 5 de maio de 2010, convida para o encontro', HOJE, null],
    ['O evento existe desde 12 de abril de 2019', HOJE, null],
    ['Sorteio dia 20 de janeiro', HOJE, null],
  ]);
});

test('nome de rua com data não é data', () => {
  casos([
    ['Rua 13 de Maio, 125', HOJE, null],
    ['Av. 17 de Agosto, Casa Forte', HOJE, null],
    ['na Praça 7 de Setembro', HOJE, null],
    ['Encontro na Praça 12 de Março, dia 14 de março', HOJE, '2027-03-14'],
  ]);
});

test('números que não são data', () => {
  casos([
    ['arrancada de 1/4 de milha', HOJE, null],
    ['atendimento 24/7', HOJE, null],
    ['combo por R$ 10/12', HOJE, null],
    ['em até 10/12x no cartão', HOJE, null],
    ['das 9h às 17h', HOJE, null],
    ['entre 14 e 22h', HOJE, null],
    ['na BR-232, km 14', HOJE, null],
    ['motor 2.0 16v com 150 cv', HOJE, null],
    ['modelo 2026/2027', HOJE, null],
    ['Telefone (81) 3456-7890', HOJE, null],
    ['mais de 200 carros e 15 mil pessoas em 3 dias', HOJE, null],
    ['https://exemplo.com.br/2026/12/20/materia-12-03', HOJE, null],
    ['Feira no Rio de Janeiro com 14 estandes', HOJE, null],
  ]);
  casos([['O encontro será no Marco Zero, dia 14', HOJE, '2027-01-14', null, 'baixa']]); // "Marco" não é março
});

test('ambiguidade: confiança baixa', () => {
  casos([
    ['Encontro dia 14 de março em Gravatá e encontro dia 22 de maio em Caruaru', HOJE, '2027-03-14', null, 'baixa'],
    ['Dias 5, 12 e 19 de março', HOJE, '2027-03-05', null, 'baixa'],
    ['de 12 a 14 e de 19 a 21 de março', HOJE, '2027-03-12', '2027-03-14', 'baixa'],
    ['de 1/03 a 30/05', HOJE, '2027-03-01', '2027-05-30', 'baixa'],
    ['Encontro 2028 acontece em 14 de março', '2026-12-26', '2027-03-14', null, 'baixa'],
  ]);
});

test('passado e futuro no mesmo texto: fica o futuro', () => {
  casos([
    ['Depois da edição de 14 de março de 2026, que reuniu 300 carros, a próxima será em 12 de setembro de 2026.', '2026-05-01', '2026-09-12', null, 'alta'],
    ['O encontro de 14/12/2025 foi um sucesso. Neste sábado tem outro.', '2026-12-21', '2026-12-26'],
  ]);
});

test('textos como os de verdade', () => {
  casos([
    ['Gravatá recebe o XXII Encontro Pernambucano de Veículos Antigos nos dias 10, 11 e 12 de abril de 2027, no Polo Cultural. A entrada é 1kg de alimento.', HOJE, '2027-04-10', '2027-04-12', 'alta'],
    ['📅 14 e 15 de março\n📍 Gravatá-PE\n🕘 9h às 18h', HOJE, '2027-03-14', '2027-03-15'],
    ['Neste domingo (27), a partir das 9h, o Shopping RioMar recebe o encontro de carros.', '2026-12-21', '2026-12-27', null, 'alta'],
    ['O evento começa na sexta (8) e segue até domingo (10) de janeiro, das 10h às 22h.', HOJE, '2027-01-08', '2027-01-10', 'alta'],
    ['Quando: 06/02/2027, às 14h. Onde: Caruaru Shopping.', HOJE, '2027-02-06', null, 'alta'],
  ]);
});

test('formato do resultado e entradas inválidas', () => {
  const r = extrairDatas('O encontro será no dia 14 de março de 2027 no parque.', HOJE);
  assert.deepEqual(Object.keys(r).sort(), ['confianca', 'fim', 'inicio', 'trecho']);
  assert.match(r.trecho, /14 de março de 2027/);
  assert.equal(extrairDatas('', HOJE), null);
  assert.equal(extrairDatas(null, HOJE), null);
  assert.equal(extrairDatas(undefined), null);
  assert.throws(() => extrairDatas('14 de março', '26/12/2026'), RangeError);
  assert.throws(() => extrairDatas('14 de março', '2026-02-30'), RangeError);
  // sem data de publicação só vale ano escrito
  assert.equal(extrairDatas('14 de março'), null);
  assert.equal(extrairDatas('14 de março de 2027').inicio, '2027-03-14');
});

test('texto em NFD (Mac) dá o mesmo resultado', () => {
  const t = 'sábado, 13 de março'.normalize('NFD');
  casos([[t, HOJE, '2027-03-13', null, 'alta']]);
  assert.equal(extrairLocal('em Gravatá'.normalize('NFD'), 'PE').cidade, 'Gravatá');
});

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const p2 = (n) => String(n).padStart(2, '0');
const texto = (ms) => new Date(ms).toISOString().slice(0, 10);
const DIA = 86_400_000;

test('todos os dias de 2027 e 2028 por extenso', () => {
  let n = 0;
  for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2028, 11, 31); t += DIA) {
    const [a, m, d] = texto(t).split('-').map(Number);
    const r = extrairDatas(`Encontro em ${d} de ${MESES[m - 1]} de ${a}.`, HOJE);
    assert.equal(r?.inicio, texto(t));
    n++;
  }
  assert.equal(n, 731);
});

test('dd/mm sem ano: 3.000 pares (publicação, evento) aleatórios', () => {
  let semente = 7;
  const rand = (max) => {
    semente = (semente * 1664525 + 1013904223) % 4294967296;
    return Math.floor((semente / 4294967296) * max);
  };
  for (let i = 0; i < 3000; i++) {
    const alvo = Date.UTC(2027, 0, 1) + rand(1400) * DIA;
    const pub = texto(alvo - rand(270) * DIA);
    const [, m, d] = texto(alvo).split('-').map(Number);
    if (m === 2 && d === 29) continue;
    const r = extrairDatas(`Encontro de carros: ${p2(d)}/${p2(m)}.`, pub);
    assert.equal(r?.inicio, texto(alvo), `pub ${pub} ${p2(d)}/${p2(m)}`);
  }
});

test('lixo aleatório nunca quebra nem devolve data impossível', () => {
  const pecas = ['14', '31', '29', '2', '1º', 'de', 'a', 'e', ',', '-', '/', '(', ')', 'março', 'fevereiro', 'abril', 'sábado', 'domingo',
    'neste', 'próximo', 'último', 'dia', 'dias', '2027', '2028', '30/04', '31/04/2027', '29/02', 'até', 'hoje', 'amanhã', 'fim de semana',
    'todo', 'mês', 'que vem', 'ano', 'Recife', 'em', 'h', '.', '\n', 'inscrições', 'encontro', 'foi', 'será', 'R$', 'km'];
  let semente = 99;
  const rand = (max) => {
    semente = (semente * 1664525 + 1013904223) % 4294967296;
    return Math.floor((semente / 4294967296) * max);
  };
  const valida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && texto(Date.parse(`${s}T12:00:00Z`)) === s;
  for (let i = 0; i < 6000; i++) {
    const t = Array.from({ length: 1 + rand(14) }, () => pecas[rand(pecas.length)]).join(rand(4) ? ' ' : '');
    const pub = texto(Date.UTC(2026, 0, 1) + rand(1100) * DIA);
    const r = extrairDatas(t, pub);
    if (r) {
      assert.ok(valida(r.inicio), `${t} -> ${r.inicio}`);
      if (r.fim !== null) assert.ok(valida(r.fim) && r.fim > r.inicio, `${t} -> ${r.inicio}..${r.fim}`);
      assert.ok(['alta', 'media', 'baixa'].includes(r.confianca), t);
    }
    extrairLocal(t, 'PE');
  }
});

test('o módulo não usa new Date com texto', () => {
  const fonte = readFileSync(new URL('../supabase/functions/eventos-coleta/extrair.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(fonte, /new Date\(\s*['"`]/);
  assert.doesNotMatch(fonte, /Date\.parse/);
  assert.doesNotMatch(fonte, /^import /m);
});

// ---------- Local ----------

/** [texto, ufPadrao, cidade, uf, confianca?] ; cidade null = resultado null. */
function lugares(lista) {
  for (const [t, padrao, cidade, uf, confianca] of lista) {
    const r = extrairLocal(t, padrao);
    const rotulo = `${JSON.stringify(t)} (${padrao}) -> ${JSON.stringify(r)}`;
    if (cidade === null) { assert.equal(r, null, rotulo); continue; }
    assert.ok(r, rotulo);
    assert.equal(r.cidade, cidade, rotulo);
    assert.equal(r.uf, uf, rotulo);
    if (confianca) assert.equal(r.confianca, confianca, rotulo);
  }
}

test('local: casos do pedido', () => {
  lugares([
    ['em Caruaru', 'PE', 'Caruaru', 'PE', 'alta'],
    ['Gravatá-PE', 'PE', 'Gravatá', 'PE', 'alta'],
    ['no Recife', 'PE', 'Recife', 'PE', 'alta'],
    ['na capital pernambucana', 'PE', 'Recife', 'PE', 'alta'],
    ['Boa Viagem', 'PE', 'Recife', 'PE'],
    ['na praia de Boa Viagem, no Recife', 'PE', 'Recife', 'PE', 'alta'],
  ]);
});

test('local: jeitos de escrever a UF', () => {
  for (const t of ['Gravatá/PE', 'Gravatá (PE)', 'Gravatá, PE', 'Gravatá – PE', 'Gravatá - PE', 'Gravatá, Pernambuco', 'GRAVATÁ-PE', 'gravata-pe']) {
    lugares([[t, 'CE', 'Gravatá', 'PE']]);
  }
  lugares([
    ['em Caruaru, Paraíba e Alagoas participam', 'PE', 'Caruaru', 'PE'],
    ['EM CARUARU, SE CHOVER O ENCONTRO MUDA', 'PE', 'Caruaru', 'PE'],
    ['em Itabaiana, SE.', 'PE', 'Itabaiana', 'SE', 'alta'],
  ]);
});

test('local: palavra comum, festa e nome próprio não viram cidade', () => {
  lugares([
    ['um carro bonito e raro', 'PE', null],
    ['na primavera tem encontro', 'PE', null],
    ['A Primavera chegou', 'PE', null],
    ['encontro de Natal dos colecionadores', 'PE', null],
    ['No Natal a gente se encontra', 'PE', null],
    ['campeonato Paulista de arrancada', 'PE', null],
    ['uma pedra no caminho', 'PE', null],
    ['na Avenida Recife', 'PE', null],
    ['Encontro em Santa Cruz do Sul', 'PE', null],
    ['em Nova Olinda', 'CE', null],
    ['no interior de Pernambuco', 'PE', null],
    ['na Região Metropolitana do Recife', 'PE', null],
    ['', 'PE', null],
  ]);
  lugares([
    ['em Primavera', 'PE', 'Primavera', 'PE', 'media'],
    ['em Bonito', 'PE', 'Bonito', 'PE', 'media'],
    ['em Natal', 'PE', 'Natal', 'RN'],
    ['Natal Revolks acontece em Olinda', 'PE', 'Olinda', 'PE', 'alta'],
    ['em Camaragibe, na Região Metropolitana do Recife', 'PE', 'Camaragibe', 'PE', 'alta'],
    ['em Santa Cruz do Capibaribe', 'PE', 'Santa Cruz do Capibaribe', 'PE', 'alta'],
  ]);
});

test('local: nomes repetidos e ambíguos', () => {
  lugares([
    ['em Santa Cruz', 'PE', null],
    ['em Vitória', 'PE', null],
    ['em Vitória', 'ES', 'Vitória', 'ES'],
    ['em Vitória de Santo Antão', 'PE', 'Vitória de Santo Antão', 'PE', 'alta'],
    ['em Vitória da Conquista', 'PE', 'Vitória da Conquista', 'BA', 'alta'],
    ['em Parnamirim', 'PE', 'Parnamirim', 'PE'],
    ['em Parnamirim', 'RN', 'Parnamirim', 'RN'],
    ['em Parnamirim, no Rio Grande do Norte', 'PE', 'Parnamirim', 'RN'],
    ['em Parnamirim-RN', 'PE', 'Parnamirim', 'RN', 'alta'],
    ['Boa Viagem-CE', 'PE', 'Boa Viagem', 'CE'],
  ]);
});

test('local: bairros, apelidos e pontos conhecidos', () => {
  lugares([
    ['no Shopping RioMar, no Pina', 'PE', 'Recife', 'PE', 'media'],
    ['na Boa Vista', 'PE', 'Recife', 'PE', 'media'],
    ['no Parque da Jaqueira, no Recife', 'PE', 'Recife', 'PE'],
    ['Encontro em Piedade', 'PE', 'Jaboatão dos Guararapes', 'PE', 'media'],
    ['em Jaboatão', 'PE', 'Jaboatão dos Guararapes', 'PE'],
    ['no Cabo', 'PE', 'Cabo de Santo Agostinho', 'PE', 'media'],
    ['em Porto de Galinhas', 'PE', 'Ipojuca', 'PE', 'media'],
    ['no Centro de Convenções de Pernambuco', 'PE', 'Olinda', 'PE', 'media'],
    ['a capital do forró recebe', 'PE', 'Caruaru', 'PE'],
    ['na capital paraibana', 'PE', 'João Pessoa', 'PB', 'alta'],
  ]);
});

test('local: várias cidades', () => {
  lugares([
    ['Colecionadores de Recife, Caruaru e João Pessoa vão a Gravatá', 'PE', 'Gravatá', 'PE'],
    ['Recife Drift Show será em Olinda', 'PE', 'Olinda', 'PE'],
    ['encontros em Gravatá e em Bezerros', 'PE', 'Gravatá', 'PE', 'baixa'],
    ['O clube de Caruaru participa do encontro em Arcoverde', 'PE', 'Arcoverde', 'PE', 'alta'],
  ]);
});

test('local: fora do Nordeste e fora da lista', () => {
  lugares([
    ['no Salão do Automóvel, em São Paulo', 'PE', 'São Paulo', 'SP', 'alta'],
    ['O encontro será em Pomerode (SC)', 'PE', 'Pomerode', 'SC', 'media'],
    ['em Águas de Lindóia-SP', 'PE', 'Águas de Lindóia', 'SP', 'media'],
    ['Em Carnaubal-CE', 'PE', 'Carnaubal', 'CE', 'media'],
    ['em Fortaleza', 'PE', 'Fortaleza', 'CE', 'alta'],
    ['encontro domingo em caruaru', 'PE', 'Caruaru', 'PE'],
  ]);
});

// ---------- Regressões: cada linha abaixo já devolveu data ou cidade errada ----------

test('dia do anúncio não é dia do evento', () => {
  casos([
    ['A prefeitura divulgou nesta quinta-feira (24) a programação do encontro de março.', HOJE, null],
    ['Nesta segunda (21), a organização anunciou o festival.', HOJE, null],
    ['O encontro de março foi anunciado neste sábado.', HOJE, null],
    ['A organização informou em 14 de dezembro que o encontro será no dia 14 de março.', HOJE, '2027-03-14'],
    ['O encontro está confirmado no sábado (2).', '2026-12-28', '2027-01-02'],
  ]);
});

test('data antiga de evento adiado e data comemorativa', () => {
  casos([
    ['O encontro foi adiado de 14 de março para 22 de maio.', HOJE, '2027-05-22'],
    ['O encontro, inicialmente previsto para 14 de março, será no dia 22 de maio.', HOJE, '2027-05-22'],
    ['A feira que seria no dia 14 de março passa para o dia 21 de março.', HOJE, '2027-03-21'],
    ['O encontro celebra o Dia Nacional do Fusca, comemorado em 20 de janeiro. A festa será no dia 24 de janeiro.', HOJE, '2027-01-24'],
  ]);
});

test('cabeçalho do portal não é o evento', () => {
  casos([
    ['Recife, sábado, 26 de dezembro de 2026\nEncontro de carros antigos reúne colecionadores', HOJE, null],
    ['Sábado, 26 de dezembro de 2026\nEncontro será no dia 14 de março', HOJE, '2027-03-14', null, 'media'],
    ['RECIFE, 26 de dezembro - Os colecionadores se preparam.', HOJE, null],
  ]);
});

test('mês citado no texto contradiz o mês deduzido: null', () => {
  casos([
    ['Gravatá vai receber o encontro em março. A abertura é no sábado (13).', HOJE, null],
    ['um sábado de março para lembrar: neste sábado de março', HOJE, null],
    ['Encontro no domingo de Páscoa', HOJE, null],
    ['no sábado de Zé Pereira', HOJE, null],
    ['O encontro acontece no último domingo', HOJE, null],
    ['O clube, que até hoje é referência, convida', HOJE, null],
  ]);
});

test('número vizinho não entra na data', () => {
  casos([
    ['Galpão 3, 14 de março', HOJE, '2027-03-14', null, 'media'],
    ['Encontro dia 14 de março, 30 estandes', HOJE, '2027-03-14', null, 'media'],
    ['14 de março, 2000 pessoas esperadas no encontro', HOJE, '2027-03-14'],
    ['Ed. 12 - Março', HOJE, null],
    ['O clube de 15 anos faz festa dia 14/03 com 1 kg de alimento para crianças de 2 a 10 anos', HOJE, '2027-03-14'],
    ['Dias 29, 30 e 1º de maio', HOJE, '2027-04-29', '2027-05-01'],
    ['de 25 a 5 de março', HOJE, '2027-02-25', '2027-03-05'],
    ['de 20 a 15 de março', HOJE, null],
  ]);
});

test('horário no meio não separa as datas; edição passada fica no ano dela', () => {
  casos([
    ['Encontro dia 14 de março, a partir das 9h, e dia 15 de março, a partir das 10h', HOJE, '2027-03-14', '2027-03-15'],
    ['O evento acontece neste sábado (26) e segue até o dia 3 de janeiro', '2026-12-21', '2026-12-26', '2027-01-03', 'alta'],
    ['A edição 2025, realizada em 14 de março, reuniu 300 carros.', HOJE, '2025-03-14'],
    ['Programação do encontro: sábado (13), palestras. O evento acontece nos dias 13 e 14 de março.', HOJE, '2027-03-13', '2027-03-14', 'media'],
  ]);
});

test('local: regressões', () => {
  lugares([
    ['em Nova Olinda-CE', 'PE', 'Nova Olinda', 'CE', 'media'],
    ['em Festa de Gravatá-PE', 'PE', 'Gravatá', 'PE'],
    ['Encontro em Bonito-PE', 'PE', 'Bonito', 'PE', 'alta'],
    ['📍 Local: Pátio do Forró, Caruaru', 'PE', 'Caruaru', 'PE', 'alta'],
    ['em Porto Calvo, AL', 'PE', 'Porto Calvo', 'AL'],
  ]);
});

// folga larga: serve para pegar regressão quadrática, não para medir a máquina
test('texto grande (200 mil caracteres) em menos de 5 s', () => {
  const t = 'O encontro de carros antigos reúne 300 veículos em Caruaru no dia 14 de março, das 9h às 17h. Sala 12, lote 3.\n'.repeat(1800);
  const t0 = performance.now();
  assert.equal(extrairDatas(t, HOJE).inicio, '2027-03-14');
  assert.equal(extrairLocal(t, 'PE').cidade, 'Caruaru');
  assert.ok(performance.now() - t0 < 5000);
});

test('fim de semana com os números; lugar dentro da cidade', () => {
  casos([
    ['O Recife recebe neste fim de semana (12 e 13) o encontro de carros antigos.', '2026-12-07', '2026-12-12', '2026-12-13', 'alta'],
    ['neste fim de semana (11, 12 e 13)', '2026-12-07', '2026-12-11', '2026-12-13', 'alta'],
    ['neste fim de semana (15 e 16)', '2026-12-07', null],
    ['no fim de semana de 13 e 14 de março', HOJE, '2027-03-13', '2027-03-14', 'alta'],
  ]);
  lugares([
    ['na Zona Sul do Recife', 'PE', 'Recife', 'PE', 'alta'],
    ['no centro de Caruaru', 'PE', 'Caruaru', 'PE', 'alta'],
  ]);
});

// Estruturas vistas em páginas reais (frases reescritas).
test('páginas reais: relacionadas, exposição longa, sábado (31) e domingo (1º)', () => {
  const natal = 'Natal terá neste fim de semana a 5ª exposição de clássicos.\nNo sábado, das 9h às 20h. No domingo, das 9h às 16h.\n';
  casos([
    [natal + 'Outro assunto qualquer em destaque\n21 de dezembro de 2026 • 3 min de leitura', '2026-04-09', '2026-04-11', '2026-04-12', 'baixa'],
    [natal + 'x '.repeat(300) + '\nA feira de Natal será em 21 de dezembro de 2026.', '2026-04-09', '2026-04-11', '2026-04-12', 'baixa'],
    ['A mostra começou nesta sexta-feira, 31 de julho, e segue aberta ao público até 13 de setembro.', '2026-07-31', '2026-07-31', '2026-09-13', 'media'],
    ['A cidade recebe, neste sábado (31) e no domingo (1º), uma exposição. Sábado, 31 de agosto: 9h às 21h. Domingo, 1º de setembro: 9h às 18h.', '2024-08-29', '2024-08-31', '2024-09-01', 'alta'],
  ]);
  lugares([
    ['• Recife\nGravatá, no Agreste de Pernambuco, recebe neste sábado a festa. Consulado no Recife apoia.', 'PE', 'Gravatá', 'PE'],
    ['Local: Polo Moveleiro — Rua Duarte Coelho, bairro Nossa Senhora das Graças, Gravatá', 'PE', 'Gravatá', 'PE', 'alta'],
  ]);
});

test('carimbo de publicação em título de aba; São Caetano paulista', () => {
  casos([
    ['Encontro de carros antigos no domingo - 21/07/2026 | Diário\n21/07/2026 | 12:30\nTrês opções de passeio neste domingo (26).', '2026-07-21', '2026-07-26', null, 'alta'],
    ['Grande região | Sábado\nSábado, 26 de Dezembro de 2026\n21/07/2026 | 12:30\nTrês opções neste domingo (26).', '2026-07-21', '2026-07-26', null, 'media'],
    ['ENCONTRO DE CLÁSSICOS\nSábado, 13 de março de 2027\ndas 9h às 17h\nInscrições até 10/03.', '2027-02-20', '2027-03-13', null, 'alta'],
    ['Portal | 21/07/2026\nEncontro de carros em julho.', '2026-07-21', null],
  ]);
  lugares([
    ['Encontro em São Caetano reúne carros antigos.', 'PE', null],
    ['Em São Caetano, no Agreste de Pernambuco, tem encontro.', 'PE', 'São Caitano', 'PE'],
    ['no Shopping RioMar Recife', 'PE', 'Recife', 'PE', 'alta'],
    ['A Arena Castelão recebe a exposição.', 'PE', 'Fortaleza', 'CE'],
  ]);
});

test('cabeçalho não engole nem é engolido sem "neste/próximo"', () => {
  casos([
    ['ENCONTRO DE CLÁSSICOS\nSábado, 13 de março de 2027\nO encontro abre sábado (13) com desfile.', '2027-02-01', '2027-03-13', null],
    ['Sábado, 26 de Dezembro de 2026\nO encontro acontece neste domingo (26).', '2026-07-21', '2026-07-26', null, 'media'],
  ]);
});

test('carimbo com rótulo "Horário:" e minuto quebrado', () => {
  casos([
    ['Terça-feira, 3 de Novembro de 2026 | Horário: 16:35', null, null],
    ['Data: 13 de março de 2027 Horário: 19h10', HOJE, '2027-03-13', null],
    ['Terça-feira, 3 de Novembro de 2026 | Horário: 16:35\nO evento acontece nos dias 5 e 6 de novembro.', '2026-11-03', '2026-11-05', '2026-11-06'],
  ]);
});
