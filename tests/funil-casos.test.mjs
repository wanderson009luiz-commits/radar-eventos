// Casos reais de erro apontados na revisão: o que passava e não devia, e o que era barrado sem motivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectarRecorrencia, extrairDatas, extrairLocal } from '../supabase/functions/eventos-coleta/extrair.js';
import { anuncioDoMaxicar, candidatoDaBusca } from '../supabase/functions/eventos-coleta/fontes.js';
import { dataDoLink, linkAceito } from '../supabase/functions/eventos-coleta/links.js';
import { classificar, mesmoAssunto } from '../supabase/functions/eventos-coleta/pipeline.js';
import { avaliar } from '../supabase/functions/eventos-coleta/relevancia.js';

const HOJE = '2026-12-27';
const real = { hoje: HOJE, avaliar, extrairDatas, extrairLocal, detectarRecorrencia };
const falso = (extra) => ({ hoje: HOJE, avaliar: () => ({ aceito: true, pontos: 5, categoria: 'encontro' }), extrairDatas: () => null, extrairLocal: () => ({ uf: 'PE', cidade: 'Recife' }), ...extra });
const cand = (titulo, extra = {}) => ({ url: 'https://exemplo.com/a', titulo, motor: 'teste', publicadoEm: '2026-12-20', ...extra });

test('convites bons que eram barrados agora entram', () => {
  for (const titulo of [
    'Encontro de carros no Parque 13 de Maio',
    'Exposição de carros antigos em Boa Viagem',
    'Venha com a turma: encontro de Fuscas',
    'Encontro de carros antigos: motos não participam',
    'Autonor 2027: palestras, workshops e expositores',
    'Palestra sobre transmissão automática no SENAI',
    'Roda de conversa sobre carros elétricos',
    'Clube apresenta o III Encontro de Carros Antigos',
    'Encontro do Veteran Car',
    'Encontro de Monzas',
    'Encontro de carangos do Agreste',
  ]) {
    const r = avaliar(titulo);
    assert.ok(r.aceito, `${titulo}: ${r.motivo}`);
  }
});

test('o que não é evento de carro fica fora, mesmo escrito de outro jeito', () => {
  for (const [titulo, motivo] of [
    ['Passeio de Lambretas e Vespas', 'moto'],
    ['Motoweek Nordeste com carros antigos', 'moto'],
    ['Encontro de carros e motos de 2 rodas', 'moto'],
    ['Oficina gratuita de mecânica no encontro de carros', 'curso'],
    ['Jovens aprendem mecânica no encontro de carros', 'curso'],
    ['Truckfest Caruaru', 'fora_de_escopo'],
    ['Feira do automóvel com saldão', 'venda'],
    ['Concessionária do Recife promove encontro de carros', 'venda'],
    ['Carro atinge público durante encontro de carros', 'noticia'],
    ['Polícia fiscaliza zerinhos em encontro de carros', 'noticia'],
    ['Campeonato de drift RC no shopping', 'brinquedo_ou_jogo'],
  ]) {
    const r = avaliar(titulo);
    assert.deepEqual([r.aceito, r.motivo], [false, motivo], titulo);
  }
});

test('em calendário só de carro, o que a descrição conta não derruba o evento', () => {
  assert.ok(avaliar('Caruaru Retrô', 'Haverá leilão beneficente de peças', { fonteDeCarro: true }).aceito);
  assert.equal(avaliar('Leilão de relíquias', '', { fonteDeCarro: true }).motivo, 'venda');
});

test('recordação, cancelado e "lotou" saem; adiado com nova data fica', () => {
  const comData = falso({ extrairDatas: () => ({ inicio: '2027-01-10', fim: null, confianca: 'alta', trecho: '10/01/2027' }) });
  for (const titulo of ['Relembre o encontro de carros antigos', 'Fotos do encontro de carros antigos', 'Encontro de carros antigos é cancelado']) {
    assert.equal(classificar(cand(titulo), comData).motivo, 'passou', titulo);
  }
  assert.equal(classificar(cand('Encontro de carros antigos lota praça no Recife'), falso()).motivo, 'passou');
  assert.equal(classificar(cand('Encontro de carros antigos é adiado para 10/01/2027'), comData).destino, 'achado');
});

test('"todo último domingo do mês" é encontro fixo, não passado; título chamando vale mais que a memória no texto', () => {
  const fixo = cand('Encontro de carros antigos no Recife todo último domingo do mês');
  assert.equal(classificar(fixo, real).destino, 'achado');
  const convite = cand('Vem aí o encontro de carros antigos no Recife', { resumo: 'A última edição reuniu 200 carros.' });
  assert.equal(classificar(convite, real).destino, 'achado');
});

test('data sem ano jogada para quase um ano depois da publicação não é tratada como certa', () => {
  const d = falso({ extrairDatas: () => ({ inicio: '2027-12-12', fim: null, confianca: 'alta', trecho: '12 de dezembro' }) });
  assert.equal(classificar(cand('Encontro de carros antigos', { publicadoEm: '2026-03-01' }), d).motivo, 'sem_data');
});

test('a barreira lê o resumo inteiro, não só o começo', () => {
  assert.equal(classificar(cand('Encontro de carros antigos', { resumo: `${'x '.repeat(900)}motos` }), falso()).motivo, 'moto');
});

test('lugar: estado por extenso, cidade no fim do título, homônimo de outro estado', () => {
  const porExtenso = classificar(cand('Vem aí encontro de carros antigos no interior da Paraíba'), falso({ extrairLocal: () => null }));
  assert.equal(porExtenso.achado?.uf, 'PB');
  const noFim = classificar(cand('Vem aí o encontro de carros antigos do sertão | Petrolina'), real);
  assert.equal(noFim.achado?.cidade, 'Petrolina');
  const jornal = classificar(cand('Vem aí o encontro de carros antigos deste ano | Folha de Caruaru'), real);
  assert.equal(jornal.motivo, 'sem_local');
  const homonimo = falso({ extrairLocal: () => ({ uf: 'PE', cidade: 'Bom Jardim' }) });
  assert.equal(classificar(cand('Vem aí encontro de carros em Bom Jardim', { resumo: 'No interior de Minas, em Minas Gerais.' }), homonimo).motivo, 'fora_da_regiao');
  assert.equal(extrairLocal('Encontro de carros antigos em São João del Rei')?.uf === 'PE', false);
  assert.equal(extrairLocal('Encontro de carros no Rio Grande do Norte')?.uf === 'RJ', false);
  assert.equal(extrairLocal('Palestra sobre freios no SENAI Caruaru')?.cidade, 'Caruaru');
});

test('cidade do anúncio não é "Veículos Antigos" nem o nome do estado', () => {
  const cidade = (t) => anuncioDoMaxicar({ titulo: t, link: 'https://m.com/x' }).evento.cidade;
  assert.equal(cidade('Encontro Nordestino de Veículos Antigos, AL – 10/1/2027'), null);
  assert.equal(cidade('Festival Antigomobilista de Alagoas, AL – 10/1/2027'), null);
  assert.equal(cidade('Encontro de Antigos de Ceará-Mirim, RN – 10/1/2027'), 'Ceará-Mirim');
});

test('repetidos: uma palavra comprida em comum ou a mesma frase em cidades diferentes não junta', () => {
  const t = (titulo, cidade = null) => ({ titulo, data_inicio: null, uf: 'PE', cidade });
  assert.equal(mesmoAssunto(t('Arrancada de Garanhuns'), t('Arrancada solidária do Araripe')), false);
  assert.equal(mesmoAssunto(t('Encontro de carros antigos', 'Caruaru'), t('Encontro de carros antigos', 'Gravatá')), false);
  assert.ok(mesmoAssunto(t('Motor Show Pernambuco abre as portas'), t('MotorShow Pernambuco chega ao RioMar')));
});

test('data de publicação no dia de Recife, não no de Londres', () => {
  const publicado = (p) => candidatoDaBusca({ url: 'https://a.com/x', titulo: 'x', texto: 'y', publicado: p }, 'tavily').publicadoEm;
  // O servidor roda em UTC e o teste daqui em Recife: a resposta tem de ser a mesma em qualquer fuso.
  const fusoAntes = process.env.TZ;
  for (const fuso of ['UTC', 'America/Recife', 'Asia/Tokyo', 'America/Los_Angeles']) {
    process.env.TZ = fuso;
    for (const [escrita, dia] of [
      ['Mon, 21 Dec 2026 01:00:00 GMT', '2026-12-20'],
      ['2026-12-21T01:00:00Z', '2026-12-20'],
      ['2026-12-21T01:00:00.000+00:00', '2026-12-20'],
      ['2026-12-21T01:00:00-03:00', '2026-12-21'],
      ['2026-12-21', '2026-12-21'],
      ['Sun, 20 Dec 2026', '2026-12-20'],
      ['December 20, 2026', '2026-12-20'],
      ['2026-12-20 23:30:00', '2026-12-20'],
    ]) assert.equal(publicado(escrita), dia, `${escrita} em ${fuso}`);
  }
  if (fusoAntes === undefined) delete process.env.TZ;
  else process.env.TZ = fusoAntes;
  // Post das 23h de 20/12 em Recife (02h do dia 21 em Londres).
  const ms = BigInt(Date.parse('2026-12-21T02:00:00Z'));
  assert.equal(dataDoLink(`https://x.com/a/status/${(ms - 1288834974657n) << 22n}`), '2026-12-20');
});

test('só post de verdade em rede social: "photography" e "watchparty" não são post', () => {
  assert.equal(linkAceito('https://facebook.com/photography'), false);
  assert.equal(linkAceito('https://facebook.com/watchparty/x'), false);
  assert.equal(linkAceito('https://facebook.com/photo.php?fbid=1'), true);
  assert.equal(linkAceito('https://facebook.com/watch/?v=1'), true);
});
