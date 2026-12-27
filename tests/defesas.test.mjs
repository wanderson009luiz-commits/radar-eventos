// Texto de fora não pode travar, encher a memória nem derrubar a rodada da busca automática.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE, coletar, lerEventos, partesData } from '../supabase/functions/eventos-coleta/coleta.js';
import { detectarRecorrencia, extrairDatas, extrairLocal } from '../supabase/functions/eventos-coleta/extrair.js';
import { anuncioDoMaxicar, candidatoDaBusca, decodificar, lerRss, lerSitemapDeNoticias } from '../supabase/functions/eventos-coleta/fontes.js';
import { classificar } from '../supabase/functions/eventos-coleta/pipeline.js';
import { comLimite } from '../supabase/functions/eventos-coleta/rede.js';
import { avaliar } from '../supabase/functions/eventos-coleta/relevancia.js';
import { permitido } from '../supabase/functions/eventos-coleta/robots.js';
import { varrer } from '../supabase/functions/eventos-coleta/varredura.js';

/** Folga grande de propósito: o que se quer pegar é o custo que explode (segundos ou minutos), não um PC lento. */
function rapido(nome, f) {
  const t = performance.now();
  f();
  const ms = performance.now() - t;
  assert.ok(ms < 2000, `${nome} levou ${Math.round(ms)} ms`);
}

test('texto feito para travar expressão regular é lido em tempo normal', () => {
  rapido('decodificar', () => decodificar('<'.repeat(200_000)));
  rapido('rss sem fechar', () => lerRss('<item>'.repeat(40_000)));
  rapido('rss sem campo', () => lerRss(`<item>${'<title'.repeat(40_000)}</item>`));
  rapido('sitemap sem fechar', () => lerSitemapDeNoticias('<url>'.repeat(40_000)));
  rapido('json-ld sem fechar', () => lerEventos('<script '.repeat(40_000)));
  rapido('robots', () => permitido(`User-agent: *\nDisallow:${' '.repeat(200_000)}x`, '/a', 'eventreader'));
  rapido('e-mail sem ponto', () => extrairDatas(`x@${'a'.repeat(100_000)} dia 10/01/2027`, '2026-12-20'));
  rapido('local', () => extrairLocal(`x@${'a'.repeat(5000)} `.repeat(4)));
  rapido('busca gigante', () => candidatoDaBusca({ url: 'https://a.com/x', titulo: '<'.repeat(100_000), texto: 'x@'.repeat(100_000) }, 'tavily'));
  rapido('maxicar gigante', () => anuncioDoMaxicar({ titulo: `${'a, PE - '.repeat(20_000)}`, link: 'https://m.com/a' }));
});

test('o que vem de fora é cortado antes de ser tratado', () => {
  const c = candidatoDaBusca({ url: 'https://a.com/x', titulo: 't'.repeat(10_000), texto: 'u'.repeat(50_000), publicado: '2026-12-20' }, 'tavily');
  assert.ok(c.titulo.length <= 500 && c.resumo.length <= 5000);
  assert.equal(anuncioDoMaxicar({ titulo: `${'x'.repeat(300)}, PE – 10/1/2027`, link: 'https://m.com/a' }), null);
  assert.equal(decodificar('a&#0;b&#x1;c'), 'a b c');
});

test('resposta grande demais é recusada; a normal passa inteira', async () => {
  await assert.rejects(comLimite(new Response('x'.repeat(5000)), 1000), /grande demais/);
  const r = await comLimite(new Response('coração', { status: 404 }), 1000);
  assert.deepEqual([r.status, r.ok, await r.text()], [404, false, 'coração']);
});

test('caractere nulo e controle não chegam ao banco; título de dois emojis não entra', () => {
  const deps = { hoje: '2026-12-27', avaliar: () => ({ aceito: true, pontos: 5, categoria: 'encontro' }), extrairDatas: () => null, extrairLocal: () => null };
  const evento = { data_inicio: '2027-02-10', uf: 'PE', cidade: 'Rec\u0000ife', local_endereco: 'Praça\u0001 X' };
  const r = classificar({ url: 'https://a.com/x', titulo: 'Encontro\u0000 de Fusca', motor: 't', evento }, deps);
  assert.doesNotMatch(JSON.stringify(r), /\\u000[01]/);
  assert.equal(r.item.nome, 'Encontro de Fusca');
  assert.equal(classificar({ url: 'https://a.com/x', titulo: '🚗🚗', motor: 't' }, deps).motivo, 'sem_nome');
});

test('hora que não existe não é gravada', () => {
  assert.deepEqual(partesData('2027-02-10T25:00:00'), { data: '2027-02-10', hora: null });
  assert.deepEqual(partesData('2027-02-10T10:75'), { data: '2027-02-10', hora: null });
  assert.deepEqual(partesData('2027-02-10T10:30'), { data: '2027-02-10', hora: '10:30' });
});

const pagina = (eventos) => `<script type="application/ld+json">${JSON.stringify(eventos)}</script>`;
const evento = (url, nome) => ({ '@type': 'Event', name: nome, url, startDate: '2027-02-10', location: { address: { addressRegion: 'PE', addressLocality: 'Recife' } } });

test('calendário: link de fora não é aberto e um item recusado pelo banco não para os outros', async () => {
  const lidos = [];
  const lista = [evento('https://atacante.example/x', 'Encontro A'), evento(`${BASE}/b`, 'Encontro Beta'), evento(`${BASE}/c`, 'Encontro Gama')];
  const gravados = [];
  const resumo = await coletar({
    buscar: async (u) => { lidos.push(u); return u === `${BASE}/pernambuco` ? pagina(lista) : pagina([]); },
    repo: {
      porUrl: async () => null,
      mesmoDia: async () => [],
      inserir: async (i) => { if (i.nome === 'Encontro Beta') throw new Error('recusado'); gravados.push(i.nome); },
    },
    hoje: '2026-12-27', estados: { PE: 'pernambuco' }, pausa: async () => {},
  });
  assert.deepEqual(lidos, [`${BASE}/pernambuco`, `${BASE}/b`, `${BASE}/c`]);
  assert.deepEqual([gravados, resumo.novos, resumo.ignorados], [['Encontro Gama'], 1, { link_de_fora: 1 }]);
  assert.match(resumo.falhas[0], /\/b: recusado/);
});

test('busca: gravação que falha vira falha anotada, e o que já foi achado nem é lido de novo', async () => {
  const gravados = [];
  let lidos = 0;
  const cand = (url, titulo) => ({ url, titulo, motor: 'teste', publicadoEm: '2026-12-20' });
  const lista = [
    cand('https://velho.com/1', 'Encontro de carros antigos no Recife'),
    cand('https://a.com/2', 'Vem aí o encontro de carros antigos de Olinda em 10/01/2027'),
    cand('https://a.com/3', 'Vem aí o encontro de Fuscas de Caruaru em 17/01/2027'),
    cand('https://a.com/3', 'Vem aí o encontro de Fuscas de Caruaru em 17/01/2027'),
  ];
  const resumo = await varrer({
    grupo: 'teste', hoje: '2026-12-27', deps: { extrairDatas, extrairLocal, detectarRecorrencia, avaliar: (...a) => { lidos++; return avaliar(...a); } },
    pedidos: [{ id: 'a:1', motor: 'a', url: 'https://a.com/x', ler: () => lista }],
    http: async () => ({ ok: true, status: 200, text: async () => '' }),
    repo: {
      porUrl: async () => null,
      mesmoDia: async () => [],
      achadosRecentes: async () => [{ url: 'https://velho.com/1', titulo: 'outro', data_inicio: null, uf: null, cidade: null }],
      inserirAchado: async (a) => { if (a.url.endsWith('/2')) throw new Error('recusado\u0000 pelo banco'); gravados.push(a.url); return true; },
      registrarExecucao: async () => {},
    },
    inicial: { falhas: ['maxicar\u0000: caiu'] },
  });
  assert.equal(lidos, 2);
  assert.deepEqual(gravados, ['https://a.com/3']);
  assert.deepEqual(resumo.ignorados, { ja_achado: 1, repetido: 1 });
  assert.deepEqual(resumo.falhas, ['maxicar : caiu', 'https://a.com/2: recusado pelo banco']);
});
