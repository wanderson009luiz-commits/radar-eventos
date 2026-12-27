import test from 'node:test';
import assert from 'node:assert/strict';
import { achadosValidos, comoEvento, dadosDoAchado, ehNovo, momento, ordenarAchados, textoDaBusca } from '../js/regras/achados.js';

const HOJE = '2026-12-26';
const AGORA = Date.parse('2026-12-26T12:00:00Z');
const achado = (extra = {}) => ({
  id: 'a1', titulo: 'Encontro de carros antigos', url: 'https://exemplo.com/a', fonte: 'exemplo.com', categoria: 'encontro',
  uf: 'PE', cidade: 'Recife', data_inicio: '2027-01-10', data_fim: null, publicado_em: '2026-12-20', pontos: 40,
  achado_em: '2026-12-26T09:00:12.345678+00:00', ...extra,
});

test('momento lê o carimbo do banco (com microssegundos) e devolve 0 para lixo', () => {
  assert.equal(momento('2026-12-26T09:00:12.345678+00:00'), Date.parse('2026-12-26T09:00:12.345Z'));
  for (const lixo of [null, undefined, '', 'ontem']) assert.equal(momento(lixo), 0, String(lixo));
});

test('achadosValidos: só o que dá para desenhar com segurança e não passou', () => {
  const bons = [achado(), achado({ id: 'b', data_inicio: null }), achado({ id: 'c', data_inicio: '2026-12-20', data_fim: '2026-12-27' })];
  const ruins = [
    achado({ id: '../x' }), achado({ titulo: '  ' }), achado({ url: 'http://exemplo.com/a' }), achado({ url: 'javascript:alert(1)' }),
    achado({ data_inicio: '2026-12-25' }), null, 'texto',
  ];
  assert.deepEqual(achadosValidos([...bons, ...ruins], HOJE).map((a) => a.id), ['a1', 'b', 'c']);
  assert.deepEqual(achadosValidos(undefined, HOJE), []);
});

test('comoEvento: sempre "data a confirmar", com a fonte', () => {
  assert.deepEqual(comoEvento(achado()), {
    slug: 'achado-a1', nome: 'Encontro de carros antigos', data_inicio: '2027-01-10', data_fim: null, data_confirmada: false,
    cidade: 'Recife', uf: 'PE', pais: 'BR', fonte_url: 'https://exemplo.com/a',
  });
  assert.equal(comoEvento(achado({ data_inicio: 'amanhã' })).data_inicio, null);
});

test('ehNovo e ordenarAchados: novos primeiro, depois PE (mais pontos) e os mais recentes', () => {
  const visto = '2026-12-25T00:00:00+00:00';
  assert.equal(ehNovo(achado(), visto, AGORA), true);
  assert.equal(ehNovo(achado({ achado_em: '2026-12-24T00:00:00Z' }), visto, AGORA), false);
  assert.equal(ehNovo(achado({ achado_em: '2026-12-25T00:00:00Z' }), null, AGORA), true);
  assert.equal(ehNovo(achado({ achado_em: '2026-12-23T00:00:00Z' }), null, AGORA), false);
  const lista = [
    achado({ id: 'velho', achado_em: '2026-12-01T00:00:00Z', pontos: 99 }), achado({ id: 'fraco', pontos: 1 }),
    achado({ id: 'forte', pontos: 80 }), achado({ id: 'forte-antes', pontos: 80, achado_em: '2026-12-26T08:00:00Z' }),
  ];
  assert.deepEqual(ordenarAchados(lista, visto, AGORA).map((a) => a.id), ['forte', 'forte-antes', 'fraco', 'velho']);
  assert.equal(lista[0].id, 'velho', 'não muda a lista recebida');
});

test('dadosDoAchado: com data oferece a agenda; sem data manda abrir o link', () => {
  const com = dadosDoAchado(achado(), HOJE, null, AGORA);
  assert.deepEqual([com.dia, com.mes, com.novo, com.categoriaRotulo], ['10', 'JAN', true, 'Encontro']);
  assert.match(com.quando, /^Data citada: /);
  assert.match(com.onde, /Recife.*exemplo\.com.*publicado em 20\/12/);
  assert.match(com.agendaUrl, /^https:\/\/calendar\.google\.com\//);
  const sem = dadosDoAchado(achado({ data_inicio: null, cidade: null, uf: null, publicado_em: null, categoria: 'x' }), HOJE, null, AGORA);
  assert.deepEqual([sem.dia, sem.mes, sem.quando, sem.agendaUrl, sem.categoria, sem.onde], ['?', 'SEM DATA', 'Data não encontrada: abra para ver', null, 'evento', 'exemplo.com']);
});

test('textoDaBusca: quando rodou, quantas fontes e quantas novidades', () => {
  const agora = new Date('2026-12-26T15:00:00Z');
  assert.equal(textoDaBusca(null, agora), 'Busca automática: todo dia às 6h.');
  assert.equal(textoDaBusca({ quando: '2026-12-26T09:00:00Z', fontes_ok: 4, achados_novos: 3, eventos_novos: 1 }, agora),
    'Busca automática: hoje às 06:00 · 4 fontes · 4 novidades');
  assert.equal(textoDaBusca({ quando: '2026-12-24T09:05:00Z', fontes_ok: 1, achados_novos: 0, eventos_novos: 1 }, agora),
    'Busca automática: 24/12 às 06:05 · 1 fonte · 1 novidade');
  assert.equal(textoDaBusca({ quando: '2026-12-26T09:00:00Z' }, agora), 'Busca automática: hoje às 06:00 · nada novo');
});
