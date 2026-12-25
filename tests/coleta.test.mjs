import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE, categoriaDe, coletar, lerEventos, paraItem, slugDe } from '../supabase/functions/eventos-coleta/coleta.js';

// Dados inventados, com a mesma estrutura do JSON-LD do calendário (o repositório é público).
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const ev = (slug, extra = {}) => ({
  '@type': 'Event', name: `Encontro ${slug}`, url: `${BASE}/${slug}`, startDate: '2027-02-10T09:00:00-03:00',
  location: { '@type': 'Place', name: 'Praça Central', address: { addressLocality: 'Cidade Exemplo', addressRegion: 'PE' } },
  ...extra,
});
const lista = (...itens) => ld({ '@type': 'ItemList', itemListElement: itens.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })) });
const CTX = { uf: 'PE', hoje: '2026-12-25' };

test('lerEventos acha eventos dentro de ItemList e soltos, e ignora bloco quebrado', () => {
  const html = `${lista(ev('a'), ev('b'))}<script type="application/ld+json">{quebrado</script>${ld(ev('c'))}`;
  assert.deepEqual(lerEventos(html).map((e) => e.url), [`${BASE}/a`, `${BASE}/b`, `${BASE}/c`]);
  assert.deepEqual(lerEventos('<html></html>'), []);
});

test('paraItem: só fatos e o link, sem descrição nem foto; horário só em evento de um dia', () => {
  const detalhe = { endDate: '2027-02-10T17:00:00-03:00', description: 'texto do site', image: 'https://x/y.jpg' };
  assert.deepEqual(paraItem(ev('a'), detalhe, CTX).item, {
    slug: 'cdh-a', nome: 'Encontro a', categoria: 'encontro', data_inicio: '2027-02-10', data_fim: null,
    hora_inicio: '09:00', hora_fim: '17:00', uf: 'PE', cidade: 'Cidade Exemplo', local_endereco: 'Praça Central',
    cancelado: false, url: `${BASE}/a`,
  });
  const dois = paraItem(ev('a'), { endDate: '2027-02-11T18:00:00-03:00' }, CTX).item;
  assert.deepEqual([dois.data_fim, dois.hora_inicio, dois.hora_fim], ['2027-02-11', null, null]);
});

test('paraItem: fim antes do início é ignorado, e meia-noite não vira horário', () => {
  const r = paraItem(ev('a', { startDate: '2027-02-10T00:00:00-03:00' }), { endDate: '2027-02-09T00:00:00-03:00' }, CTX).item;
  assert.deepEqual([r.data_inicio, r.data_fim, r.hora_inicio], ['2027-02-10', null, null]);
});

test('paraItem: moto, curso e caminhão no nome ou na descrição barram; outro estado, passado, data ruim e link de fora também', () => {
  assert.equal(paraItem(ev('a', { name: 'Moto Fest' }), null, CTX).motivo, 'moto');
  assert.equal(paraItem(ev('a'), { description: 'Carros antigos e motos clássicas' }, CTX).motivo, 'moto');
  assert.equal(paraItem(ev('a'), { description: 'Inclui workshop de funilaria' }, CTX).motivo, 'curso');
  assert.equal(paraItem(ev('a', { name: 'Encontro de Caminhões' }), null, CTX).motivo, 'fora_de_escopo');
  assert.equal(paraItem(ev('a'), null, { uf: 'BA', hoje: CTX.hoje }).motivo, 'outro_estado');
  assert.equal(paraItem(ev('a', { startDate: '2026-12-01' }), null, CTX).motivo, 'passou');
  assert.equal(paraItem(ev('a', { startDate: '2027-02-30' }), null, CTX).motivo, 'data_invalida');
  assert.equal(paraItem(ev('a', { url: 'https://outro.site/a' }), null, CTX).motivo, 'sem_link');
});

test('categoriaDe e slugDe', () => {
  assert.equal(categoriaDe('Fórum Automotivo'), 'palestra');
  assert.equal(categoriaDe('Salão do Carro Antigo'), 'evento');
  assert.equal(categoriaDe('12º Encontro de Antigos'), 'encontro');
  assert.equal(slugDe(`${BASE}/2o-encontro-de-poções-ba?x=1`), 'cdh-2o-encontro-de-pocoes-ba');
});

test('coletar: insere o novo, não repete, atualiza só o que veio da coleta, marca cancelado e anota página que falhou', async () => {
  const existentes = [
    { id: 1, url: `${BASE}/igual`, nome: 'Encontro igual', data_inicio: '2027-02-10', cidade: 'Cidade Exemplo', origem: 'coleta' },
    { id: 2, url: `${BASE}/mudou`, nome: 'Encontro mudou', data_inicio: '2027-02-01', cidade: 'Cidade Exemplo', origem: 'coleta' },
    { id: 3, url: `${BASE}/manual`, nome: 'Encontro manual', data_inicio: '2027-01-01', cidade: 'Cidade Exemplo', origem: 'manual' },
    { id: 4, url: `${BASE}/cancelado`, nome: 'Encontro cancelado', data_inicio: '2027-02-10', cidade: 'Cidade Exemplo', origem: 'coleta' },
    { id: 5, url: 'https://outro', nome: 'Encontro Anual do Sertão', data_inicio: '2027-02-10', cidade: 'Cidade Exemplo', origem: 'manual' },
  ];
  const eventos = [
    ev('novo', { startDate: '2027-03-05T09:00:00-03:00' }), ev('igual'), ev('mudou'), ev('manual'),
    ev('cancelado', { eventStatus: 'https://schema.org/EventCancelled' }), ev('sertao', { name: 'Encontro do Sertão' }),
    ev('moto', { name: 'Moto Encontro' }), ev('velho', { startDate: '2026-11-01' }),
  ];
  const inseridos = [];
  const atualizados = [];
  const repo = {
    porUrl: async (url) => existentes.find((i) => i.url === url) ?? null,
    mesmoDia: async (data, cidade) => existentes.filter((i) => i.data_inicio === data && i.cidade === cidade).map((i) => i.nome),
    inserir: async (item) => inseridos.push(item.slug),
    atualizar: async (id, item) => atualizados.push([id, item.data_inicio, item.cancelado]),
  };
  const buscar = async (url) => {
    if (url === `${BASE}/pernambuco`) return lista(...eventos);
    if (url === `${BASE}/paraiba`) throw new Error('HTTP 503');
    return ld(eventos.find((e) => e.url === url));
  };
  const r = await coletar({ buscar, repo, hoje: '2026-12-25', estados: { PE: 'pernambuco', PB: 'paraiba' }, pausa: async () => {} });
  assert.deepEqual(inseridos, ['cdh-novo']);
  assert.deepEqual(atualizados, [[2, '2027-02-10', false], [4, '2027-02-10', true]]);
  assert.deepEqual([r.paginas, r.novos, r.atualizados], [1, 1, 2]);
  assert.deepEqual(r.ignorados, { ja_estava: 2, repetido: 1, moto: 1, passou: 1 });
  assert.deepEqual(r.falhas, ['PB: HTTP 503']);
});

test('filtros.js da função é cópia exata do filtro do site', () => {
  const ler = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(ler('../supabase/functions/eventos-coleta/filtros.js'), ler('../js/regras/filtros.js'));
});
