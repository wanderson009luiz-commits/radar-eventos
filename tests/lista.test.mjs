import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ordenarCatalogo, dadosDoCartao } from '../js/regras/lista.js';

const seed = JSON.parse(readFileSync(new URL('../supabase/seed/dados-iniciais.json', import.meta.url), 'utf8'));
const por = (slug) => seed.find((i) => i.slug === slug);
const HOJE = '2026-11-20';

test('ordenarCatalogo em 2026-11-20: 3 acontecendo primeiro, depois os futuros por data, e 2 em espera', () => {
  const { datados, espera } = ordenarCatalogo(seed, HOJE);
  assert.deepEqual(datados.map((e) => e.slug), [
    '18-encontro-nordestino-de-fusca',
    '6-encontro-regional-gurgel-nordeste',
    'xxi-encontro-pernambucano-veiculos-antigos',
    'recife-drift-show-2026',
    'rota-67-festival-10-anos',
    'volksfriends-2026',
    'automec-2027',
    'ebaa-2027',
  ]);
  assert.deepEqual(espera.map((e) => e.slug), ['2-forum-estadual-automotivo-pernambuco', 'congresso-brasileiro-do-mecanico-10']);
});

test('passou sai; cancelado e adiado ficam até a data original passar', () => {
  const base = { nome: 'Teste', categoria: 'evento', uf: 'PE' };
  const lista = [
    { ...base, slug: 'passado', data_inicio: '2026-11-10', data_fim: '2026-11-12' },
    { ...base, slug: 'cancelado-futuro', data_inicio: '2026-12-01', situacao_manual: 'cancelado' },
    { ...base, slug: 'cancelado-passado', data_inicio: '2026-11-01', situacao_manual: 'cancelado' },
    { ...base, slug: 'adiado-hoje', data_inicio: '2026-11-20', situacao_manual: 'adiado' },
    { ...base, slug: 'adiado-passado', data_inicio: '2026-11-19', situacao_manual: 'adiado' },
  ];
  assert.deepEqual(ordenarCatalogo(lista, HOJE).datados.map((e) => e.slug), ['adiado-hoje', 'cancelado-futuro']);
});

test('ordenarCatalogo com catálogo vazio devolve duas listas vazias', () => {
  assert.deepEqual(ordenarCatalogo([], HOJE), { datados: [], espera: [] });
});

test('dadosDoCartao: Recife Drift Show', () => {
  const c = dadosDoCartao(por('recife-drift-show-2026'), HOJE);
  assert.equal(c.categoria, 'evento');
  assert.equal(c.categoriaRotulo, 'Evento');
  assert.equal(c.nome, 'Recife Drift Show 2026');
  assert.equal(c.dia, '28');
  assert.equal(c.mes, 'NOV');
  assert.equal(c.datas, '28 e 29/11/2026');
  assert.equal(c.horario, '11h às 20h');
  assert.equal(c.local, 'Olinda-PE');
  assert.equal(c.preco, 'R$ 44,50 a R$ 596,00');
  assert.equal(c.contagem, 'faltam 8 dias');
  assert.deepEqual(c.selos.map((s) => s.tipo), ['confirmada']);
  assert.equal(c.situacao, null);
});

test('dadosDoCartao: Gravatá tem os selos não confirmada e datas divergem, e está acontecendo', () => {
  const c = dadosDoCartao(por('xxi-encontro-pernambucano-veiculos-antigos'), HOJE);
  assert.equal(c.categoriaRotulo, 'Encontro');
  assert.equal(c.datas, '20 a 22/11/2026');
  assert.deepEqual(c.selos.map((s) => [s.tipo, s.rotulo]), [['nao_confirmada', 'Não confirmada'], ['divergem', 'Datas divergem']]);
  assert.deepEqual(c.situacao, { tipo: 'acontecendo', rotulo: 'Começa hoje' });
  assert.equal(c.contagem, '');
});

test('dadosDoCartao: no dia, só diz "Acontecendo agora" depois da hora de começar e avisa quando já acabou', () => {
  const ev = { slug: 'x', nome: 'X', categoria: 'encontro', data_inicio: HOJE, hora_inicio: '15:00:00', hora_fim: '22:00:00' };
  const rotulo = (hora, extra = {}) => dadosDoCartao({ ...ev, ...extra }, HOJE, hora).situacao.rotulo;
  assert.equal(rotulo('00:40'), 'É hoje');
  assert.equal(rotulo('14:59'), 'É hoje');
  assert.equal(rotulo('15:00'), 'Acontecendo agora');
  assert.equal(rotulo('22:00'), 'Já encerrou hoje');
  assert.equal(rotulo(undefined), 'É hoje');
  // Sem hora conhecida, ou virando a noite, não inventa começo nem fim.
  assert.equal(rotulo('23:00', { hora_inicio: null, hora_fim: null }), 'É hoje');
  assert.equal(rotulo('23:00', { hora_fim: '00:00:00' }), 'Acontecendo agora');
  // Vários dias: no primeiro "Começa hoje"; do segundo em diante, acontecendo.
  assert.equal(rotulo('08:00', { data_fim: '2026-11-22' }), 'Começa hoje');
  assert.equal(rotulo('08:00', { data_inicio: '2026-11-19', data_fim: '2026-11-22' }), 'Acontecendo agora');
});

test('dadosDoCartao: o local (praça, parque, pavilhão) aparece no cartão', () => {
  const ev = { slug: 'x', nome: 'X', categoria: 'encontro', data_inicio: HOJE };
  assert.equal(dadosDoCartao({ ...ev, local_endereco: ' Orla de Piedade ' }, HOJE).endereco, 'Orla de Piedade');
  assert.equal(dadosDoCartao(ev, HOJE).endereco, '');
});

test('dadosDoCartao: item em espera mostra sem data e o mês em que costuma acontecer', () => {
  const congresso = dadosDoCartao(por('congresso-brasileiro-do-mecanico-10'), HOJE);
  assert.equal(congresso.dia, '—');
  assert.equal(congresso.mes, 'SEM DATA');
  assert.equal(congresso.datas, 'Sem data ainda');
  assert.equal(congresso.costuma, 'Costuma ser em outubro');
  assert.equal(congresso.local, 'Local a confirmar');
  const forum = dadosDoCartao(por('2-forum-estadual-automotivo-pernambuco'), HOJE);
  assert.equal(forum.costuma, 'Costuma ser em novembro');
  assert.equal(forum.local, 'PE (cidade a confirmar)');
});

test('dadosDoCartao: evento no exterior sem UF e sem data de fim não quebra', () => {
  const c = dadosDoCartao({ slug: 's', nome: 'Stuttgart Show', categoria: 'evento', pais: 'DE', cidade: 'Stuttgart', uf: null, data_inicio: '2026-12-10', data_fim: null }, HOJE);
  assert.equal(c.local, 'Stuttgart, DE');
  assert.equal(c.datas, '10/12/2026');
  assert.equal(c.contagem, 'faltam 20 dias');
});

test('dadosDoCartao: agendaUrl só existe para o que vai acontecer ou está acontecendo', () => {
  const drift = dadosDoCartao(por('recife-drift-show-2026'), HOJE);
  assert.match(drift.agendaUrl, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&/);
  assert.equal(new URL(drift.agendaUrl).searchParams.get('dates'), '20261128/20261130');
  const acontecendo = dadosDoCartao(por('xxi-encontro-pernambucano-veiculos-antigos'), HOJE);
  assert.equal(new URL(acontecendo.agendaUrl).searchParams.get('dates'), '20261120/20261123');
  assert.equal(dadosDoCartao(por('congresso-brasileiro-do-mecanico-10'), HOJE).agendaUrl, null);
  const base = { slug: 'x', nome: 'Show', categoria: 'evento', uf: 'PE', cidade: 'Recife', data_inicio: '2026-12-01' };
  assert.equal(dadosDoCartao({ ...base, situacao_manual: 'cancelado' }, HOJE).agendaUrl, null);
  assert.equal(dadosDoCartao({ ...base, situacao_manual: 'adiado' }, HOJE).agendaUrl, null);
  assert.ok(dadosDoCartao(base, HOJE).agendaUrl);
});

test('dadosDoCartao: Instagram do organizador e site oficial viram links; handle inválido ou link sem https não', () => {
  const base = { slug: 's', nome: 'Show', categoria: 'evento', uf: 'PE', data_inicio: '2027-01-10' };
  const c = dadosDoCartao({ ...base, instagram: 'antigosimbiribeira', link_oficial: 'https://exemplo.com.br/' }, HOJE);
  assert.deepEqual(c.instagram, { url: 'https://www.instagram.com/antigosimbiribeira/', rotulo: '@antigosimbiribeira' });
  assert.equal(c.site, 'https://exemplo.com.br/');
  const ruim = dadosDoCartao({ ...base, instagram: 'não vale', link_oficial: 'javascript:alert(1)' }, HOJE);
  assert.equal(ruim.instagram, null);
  assert.equal(ruim.site, null);
});

test('dadosDoCartao: fontes viram links pelo nome do site, sem repetir site nem o site oficial, no máximo 3', () => {
  const base = { slug: 's', nome: 'Encontro X', cidade: 'Recife', categoria: 'encontro', uf: 'PE', data_inicio: '2027-01-10' };
  const urls = ['https://exemplo.com.br/', 'https://www.folhape.com.br/a', 'https://folhape.com.br/b', 'javascript:alert(1)', 'tel:0800', 'https://g1.globo.com/c', 'https://a.com/', 'https://b.com/'];
  const c = dadosDoCartao({ ...base, link_oficial: 'https://exemplo.com.br', fontes: urls.map((url) => ({ rotulo: 'materia', url })) }, HOJE);
  assert.deepEqual(c.fontes, [
    { url: 'https://www.folhape.com.br/a', rotulo: 'folhape.com.br' },
    { url: 'https://g1.globo.com/c', rotulo: 'g1.globo.com' },
    { url: 'https://a.com/', rotulo: 'a.com' },
  ]);
  assert.deepEqual(dadosDoCartao(base, HOJE).fontes, []);
  assert.deepEqual(dadosDoCartao({ ...base, fontes: null }, HOJE).fontes, []);
});

test('ordenarCatalogo: na espera, primeiro os de toda semana ou todo mês, depois pelo próximo mês em que costumam acontecer', () => {
  const item = (slug, mes) => ({ slug, nome: slug, categoria: 'encontro', situacao_manual: 'sem_data', mes_costuma: mes });
  const lista = [item('dezembro', 12), item('janeiro', 1), item('semanal'), item('novembro', 11), item('abril', 4)];
  const ordem = (hoje) => ordenarCatalogo(lista, hoje).espera.map((e) => e.slug);
  assert.deepEqual(ordem('2026-12-25'), ['semanal', 'janeiro', 'abril', 'novembro', 'dezembro']);
  assert.deepEqual(ordem('2027-01-05'), ['semanal', 'janeiro', 'abril', 'novembro', 'dezembro']);
  assert.deepEqual(ordem('2027-01-25'), ['semanal', 'abril', 'novembro', 'dezembro', 'janeiro']);
});

test('dadosDoCartao: gratuito, cancelado e nome com HTML ficam como texto puro', () => {
  const c = dadosDoCartao({ slug: 'h', nome: '<img src=x onerror=alert(1)> 🏁', categoria: 'palestra', uf: 'PE', data_inicio: '2026-12-01', gratuito: true, preco_texto: null, situacao_manual: 'cancelado' }, HOJE);
  assert.equal(c.nome, '<img src=x onerror=alert(1)> 🏁');
  assert.equal(c.preco, 'Gratuito');
  assert.deepEqual(c.situacao, { tipo: 'cancelado', rotulo: 'Cancelado' });
  assert.equal(c.contagem, '');
});
