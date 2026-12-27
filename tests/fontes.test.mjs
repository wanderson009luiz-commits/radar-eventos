import test from 'node:test';
import assert from 'node:assert/strict';
import { dataDoLink, linkAceito } from '../supabase/functions/eventos-coleta/links.js';
import {
  anuncioDoMaxicar, candidatoDaBusca, decodificar, limparLegenda, linkDoBing, lerRss, lerSitemapDeNoticias, pedidosDeAgenda,
  pedidosDeBusca, pedidosDeNoticias, periodo, tituloDaPostagem, candidatoDoEvento, paginasNovas, pedidosDeCalendario,
} from '../supabase/functions/eventos-coleta/fontes.js';

test('dataDoLink: a data que o próprio número do post carrega (4 amostras conferidas na busca)', () => {
  assert.equal(dataDoLink('https://instagram.com/reel/CpLhswhPxdq'), '2023-02-27');
  assert.equal(dataDoLink('https://www.instagram.com/reels/DdB9TVchkXy/'), '2026-09-08');
  assert.equal(dataDoLink('https://instagram.com/reel/DgATnlURzRH'), '2026-11-21');
  assert.equal(dataDoLink('https://www.instagram.com/alguem/p/Dgz0lYLx0mR/?img_index=1'), '2026-12-11');
  const ms = BigInt(Date.parse('2026-03-05T12:00:00Z'));
  assert.equal(dataDoLink(`https://x.com/a/status/${(ms - 1288834974657n) << 22n}`), '2026-03-05');
  assert.equal(dataDoLink(`https://www.tiktok.com/@a/video/${(ms / 1000n) << 32n}`), '2026-03-05');
  for (const url of ['https://instagram.com/perfil', 'https://exemplo.com/p/CpLhswhPxdq', 'https://x.com/a/status/12', 'nada', null, 'https://instagram.com/p/AAAAAAAAAAA']) {
    assert.equal(dataDoLink(url), null, String(url));
  }
});

test('linkAceito: post, evento e página de conteúdo sim; perfil, lista, loja, vídeo e http não', () => {
  for (const url of [
    'https://instagram.com/p/DgEHXeqPwWv', 'https://www.instagram.com/clube/reel/DgATnlURzRH/', 'https://facebook.com/events/123456/',
    'https://www.facebook.com/clube/posts/999', 'https://m.facebook.com/groups/opala/permalink/5', 'https://x.com/a/status/1',
    'https://recentro.recife.pe.gov.br/carros-musica', 'https://festivaldecarros.com.br/', 'https://www.sympla.com.br/evento/encontro/1',
  ]) assert.equal(linkAceito(url), true, url);
  for (const url of [
    'https://instagram.com/feiralivreauto', 'https://www.instagram.com/popular/feir%C3%A3o', 'https://instagram.com/explore/tags/carros',
    'https://facebook.com/clube', 'https://www.youtube.com/watch?v=1', 'https://pe.olx.com.br/autos', 'https://br.linkedin.com/jobs/x',
    'https://site.com.br/tag/carros-antigos/', 'https://site.com.br/categoria/eventos', 'http://site.com.br/encontro', 'javascript:alert(1)', '',
  ]) assert.equal(linkAceito(url), false, url);
});

test('limparLegenda tira curtidas, "profile picture", convite de entrada e hashtags', () => {
  const t = limparLegenda('445 likes, 19 comments - clube.x on September 8, 2026: "O encontro é sábado #carros #motos  clube.x\'s profile picture  Log In Sign Up');
  assert.match(t, /^O encontro é sábado/);
  assert.doesNotMatch(t, /likes|#|profile|Log In/);
});

test('tituloDaPostagem: título de conta vira o trecho da legenda que fala do evento', () => {
  assert.equal(tituloDaPostagem('Instagram', limparLegenda("clube.x's profile picture  clube.x  Cais da Alfândega  ENCONTRO AUTOMOTIVO DO CLUBE X — NOVEMBRO      Mais uma edição")),
    'Encontro Automotivo do Clube X — Novembro');
  assert.equal(tituloDaPostagem('EQUIPE RECIFE DRIFT (@recifedrift) • Instagram reel', 'RECIFE DRIFT SHOW 2027 PERNAMBUCO CENTRO DE CONVENÇÕES OLINDA - PE DIAS 28 E 29 DE NOVEMBRO'),
    'Recife Drift Show 2027 Pernambuco Centro de Convenções Olinda - PE');
  assert.equal(tituloDaPostagem('Radar Fitness | O Recife Drift Show chega à segunda edição no sábado', ''), 'O Recife Drift Show chega à segunda edição no sábado');
  assert.equal(tituloDaPostagem('Encontro de Carros Antigos | Instagram', 'qualquer coisa'), 'Encontro de Carros Antigos');
  const longo = tituloDaPostagem('Instagram', `Encontro ${'muito '.repeat(40)}grande`);
  assert.ok(longo.length <= 93 && longo.endsWith('...'), longo);
});

test('candidatoDaBusca: data do link vale mais que a do buscador; rede social ganha nome da conta', () => {
  const c = candidatoDaBusca({ url: 'https://instagram.com/reel/DgATnlURzRH', titulo: 'EQUIPE (@recifedrift) • Instagram reel', texto: 'Drift show dia 28', publicado: 'Sun, 20 Dec 2026' }, 'keenable');
  assert.deepEqual([c.publicadoEm, c.fonte, c.motor, c.titulo], ['2026-11-21', 'Instagram @recifedrift', 'keenable', 'Drift show dia 28']);
  const web = candidatoDaBusca({ url: 'https://jornal.com.br/a', titulo: 'Encontro &amp; exposição', texto: '<p>Sábado</p>', publicado: 'Sun, 20 Dec 2026' }, 'tavily');
  assert.deepEqual([web.titulo, web.resumo, web.publicadoEm, web.fonte], ['Encontro & exposição', 'Sábado', '2026-12-20', undefined]);
  assert.equal(candidatoDaBusca({ url: 'https://instagram.com/perfil', titulo: 'x', texto: 'y' }, 'keenable'), null);
});

test('buscadores: sem chave usam o modo aberto; com chave mandam a chave no cabeçalho, nunca no endereço', () => {
  const abertos = pedidosDeBusca({ hoje: '2026-12-26' });
  assert.ok(abertos.length >= 18 && abertos.length <= 30, String(abertos.length));
  const k = abertos.find((p) => p.motor === 'keenable');
  assert.equal(k.url, 'https://api.keenable.ai/v1/search/public');
  assert.equal(k.init.headers['x-keenable-title'], 'event-reader');
  assert.equal(JSON.parse(k.init.body).published_after, '2026-08-28');
  assert.ok(abertos.some((p) => JSON.parse(p.init.body).site === 'instagram.com'));
  assert.equal(abertos.find((p) => p.motor === 'tavily').init.headers['x-tavily-access-mode'], 'keyless');
  const comChave = pedidosDeBusca({ hoje: '2026-12-26', chaves: { keenable: 'kk-segredo', tavily: 'tt-segredo' } });
  assert.equal(comChave.find((p) => p.motor === 'keenable').init.headers['x-api-key'], 'kk-segredo');
  assert.equal(comChave.find((p) => p.motor === 'tavily').init.headers.authorization, 'Bearer tt-segredo');
  for (const p of comChave) assert.ok(!p.url.includes('segredo') && !p.id.includes('segredo') && !p.init.body.includes('segredo'));
  const lidos = k.ler(JSON.stringify({ results: [{ url: 'https://jornal.com.br/a', title: 'Encontro', snippet: 's' }, { url: 'https://youtube.com/x', title: 'n' }] }));
  assert.deepEqual(lidos.map((c) => c.url), ['https://jornal.com.br/a']);
  assert.deepEqual(k.ler('{}'), []);
});

test('RSS: CDATA, entidades e o redirecionador do Bing', () => {
  const xml = `<rss><channel><title>x</title><item><title><![CDATA[Encontro &#8211; Recife]]></title>
    <link>https://www.bing.com/news/apiclick.aspx?ref=a&amp;url=https%3a%2f%2fjornal.com.br%2fa&amp;c=1</link>
    <pubDate>Sun, 20 Dec 2026 10:00:00 GMT</pubDate><description>Carros &amp; antigos</description></item></channel></rss>`;
  const [item] = lerRss(xml);
  assert.equal(item.titulo, 'Encontro – Recife');
  assert.equal(linkDoBing(item.link), 'https://jornal.com.br/a');
  const [bing] = pedidosDeNoticias();
  assert.equal(bing.robots, true);
  assert.deepEqual(bing.ler(xml).map((c) => [c.url, c.resumo, c.publicadoEm, c.motor]), [['https://jornal.com.br/a', 'Carros & antigos', '2026-12-20', 'bing']]);
  assert.deepEqual(lerRss('<html>bloqueado</html>'), []);
  assert.equal(decodificar('a &#x41; &desconhecida; b'), 'a A &desconhecida; b');
});

test('periodo: os jeitos de escrever data dos anúncios', () => {
  assert.deepEqual(periodo('24 a 26/10/2027'), { inicio: '2027-10-24', fim: '2027-10-26' });
  assert.deepEqual(periodo('23 e 24/5/2027'), { inicio: '2027-05-23', fim: '2027-05-24' });
  assert.deepEqual(periodo('13/7/2027'), { inicio: '2027-07-13', fim: null });
  assert.deepEqual(periodo('28/11 a 2/12/2027'), { inicio: '2027-11-28', fim: '2027-12-02' });
  assert.deepEqual(periodo('28/12 a 2/1/2028'), { inicio: '2027-12-28', fim: '2028-01-02' });
  for (const ruim of ['31/2/2027', '10 a 40/1/2027', 'amanhã', '']) assert.equal(periodo(ruim), null, ruim);
});

test('anuncioDoMaxicar: só anúncio completo de estado do Nordeste', () => {
  assert.deepEqual(anuncioDoMaxicar({ titulo: 'XX Encontro Pernambucano de Veículos Antigos – Gravatá, PE • 24 a 26/10/2027', link: 'https://m.com/a' }), {
    url: 'https://m.com/a', titulo: 'XX Encontro Pernambucano de Veículos Antigos', motor: 'maxicar', soCarro: true,
    evento: { data_inicio: '2027-10-24', data_fim: '2027-10-26', uf: 'PE', cidade: 'Gravatá' },
  });
  assert.equal(anuncioDoMaxicar({ titulo: 'Classic Car Show – Encontro Pessoense – João Pessoa, PB – 7 a 9/11/2027', link: 'https://m.com/b' }).evento.cidade, 'João Pessoa');
  for (const titulo of ['Encontro em Juiz de Fora – Juiz de Fora, MG – 27/8/2027', 'Isenção de IPVA é aprovada', 'Clubes de Veículos Antigos – Pernambuco']) {
    assert.equal(anuncioDoMaxicar({ titulo, link: 'https://m.com/c' }), null, titulo);
  }
});

test('agenda do Maxicar: descobre os anos (deste em diante) e pede os anúncios deles', () => {
  const [anos] = pedidosDeAgenda({ hoje: '2026-12-26' });
  assert.ok(anos.robots && anos.url.startsWith('https://www.maxicar.com.br/wp-json/wp/v2/categories?parent=2991'));
  assert.deepEqual(anos.ler('[]'), []);
  const [eventos] = anos.seguir(JSON.stringify([{ id: 9077, name: '2025' }, { id: 9523, name: '2026' }, { id: 10305, name: '2027' }, { id: 1, name: 'Destaques' }]));
  assert.match(eventos.url, /\/posts\?categories=9523,10305&per_page=100/);
  assert.equal(eventos.robots, true);
  const lidos = eventos.ler(JSON.stringify([
    { link: 'https://m.com/a', title: { rendered: '12&#186; Encontro de Veículos Antigos de Amargosa, BA &#8211; 19 a 21/3/2027' } },
    { link: 'https://m.com/b', title: { rendered: 'Encontro em Lages, SC &#8211; 1&#186; e 2/8/2027' } },
    { link: 'https://m.com/c', title: { rendered: 'Matéria solta' } },
  ]));
  assert.deepEqual(lidos.map((c) => [c.url, c.evento.cidade, c.evento.data_inicio]), [['https://m.com/a', 'Amargosa', '2027-03-19']]);
  assert.equal(lidos[0].titulo, '12º Encontro de Veículos Antigos de Amargosa');
  const cidade = (t) => anuncioDoMaxicar({ titulo: t, link: 'https://m.com/x' }).evento.cidade;
  assert.equal(cidade('Encontro de Antigos do Cabo de Santo Agostinho, PE – 10/1/2027'), 'Cabo de Santo Agostinho');
  assert.equal(cidade('Encontro de Fuscas em Gravatá, PE – 10/1/2027'), 'Gravatá');
  assert.equal(cidade('Encontro de Veículos Antigos de Paraíba do Sul, BA • 23 e 24/5/2027'), 'Paraíba do Sul');
  assert.equal(cidade('Dia Nacional do Fusca – Shopping X – Caruaru, PE – 17/1/2027'), 'Caruaru');
  assert.throws(() => anos.seguir('[{"id":9077,"name":"2025"}]'), /sem categoria/);
});

test('periodo com ordinal e barra sobrando', () => {
  assert.deepEqual(periodo('31/7/ a 1º/8/2027'), { inicio: '2027-07-31', fim: '2027-08-01' });
  assert.deepEqual(periodo('1º e 2/5/2027'), { inicio: '2027-05-01', fim: '2027-05-02' });
});

test('sitemap de jornal: endereço, título e dia local da publicação', () => {
  const xml = `<urlset><url><loc>https://www.folhape.com.br/noticias/encontro/1/</loc><news:news><news:publication_date>2026-12-26T22:22:00-03:00</news:publication_date>
    <news:title><![CDATA[Encontro de carros antigos no Recife]]></news:title></news:news></url></urlset>`;
  assert.deepEqual(lerSitemapDeNoticias(xml), [{ link: 'https://www.folhape.com.br/noticias/encontro/1/', titulo: 'Encontro de carros antigos no Recife', publicado: '2026-12-26T22:22:00-03:00' }]);
  const folha = pedidosDeNoticias().find((p) => p.motor === 'folhape');
  assert.ok(folha.robots);
  assert.deepEqual(folha.ler(xml).map((c) => [c.publicadoEm, c.motor]), [['2026-12-26', 'folhape']]);
});

const MAPA = `<urlset>
<url><loc>https://autogarageclassicos.com.br/eventos/antigo-10-01-2026</loc><lastmod>2026-12-25T00:00:00.000Z</lastmod></url>
<url><loc>https://autogarageclassicos.com.br/eventos/novo-15-01-2027</loc><lastmod>2026-12-25T10:00:00.000Z</lastmod></url>
<url><loc>https://autogarageclassicos.com.br/eventos/parado-20-02-2027</loc><lastmod>2026-11-01T00:00:00.000Z</lastmod></url>
<url><loc>https://autogarageclassicos.com.br/eventos/hoje-26-12-2026</loc><lastmod>2026-12-24T00:00:00.000Z</lastmod></url>
<url><loc>https://autogarageclassicos.com.br/veiculos/opala-01-01-2027</loc><lastmod>2026-12-25T00:00:00.000Z</lastmod></url>
</urlset>`;

test('agenda dos clubes: só evento por vir e mexido há pouco (ou tudo, na primeira carga)', () => {
  const url = (s) => `https://autogarageclassicos.com.br/eventos/${s}`;
  assert.deepEqual(paginasNovas(MAPA, { hoje: '2026-12-26', dias: 3 }), [url('novo-15-01-2027'), url('hoje-26-12-2026')]);
  assert.deepEqual(paginasNovas(MAPA, { hoje: '2026-12-26', dias: 800 }), [url('novo-15-01-2027'), url('hoje-26-12-2026'), url('parado-20-02-2027')]);
  const [mapa] = pedidosDeCalendario({ hoje: '2026-12-26', dias: 800, pular: 1, limite: 1 });
  assert.ok(mapa.robots && mapa.url === 'https://autogarageclassicos.com.br/sitemap.xml');
  assert.deepEqual(mapa.seguir(MAPA).map((p) => [p.url, p.robots]), [[url('hoje-26-12-2026'), true]]);
});

test('agenda dos clubes: página vira evento só se for do Nordeste, com data; descrição vai junto para o veto', () => {
  const ev = {
    '@type': 'Event', name: '2º Encontro de Carros Antigos de Poções', startDate: '2027-01-23T08:00:00-03:00', endDate: '2027-01-24T18:00:00-03:00',
    description: 'Encontro de carros antigos.', eventStatus: 'https://schema.org/EventScheduled',
    location: { name: 'Praça Central', address: { addressLocality: ' Poções ', addressRegion: 'ba' } },
  };
  assert.deepEqual(candidatoDoEvento(ev, 'https://a.com/x'), {
    url: 'https://a.com/x', titulo: '2º Encontro de Carros Antigos de Poções', resumo: 'Encontro de carros antigos.', motor: 'autogarage', soCarro: true,
    evento: { data_inicio: '2027-01-23', data_fim: '2027-01-24', hora_inicio: '08:00', uf: 'BA', cidade: 'Poções', local_endereco: 'Praça Central', cancelado: false },
  });
  assert.equal(candidatoDoEvento({ ...ev, location: { address: { addressRegion: 'MG' } } }, 'u'), null);
  assert.equal(candidatoDoEvento({ ...ev, startDate: 'em breve' }, 'u'), null);
  const [mapa] = pedidosDeCalendario({ hoje: '2026-12-26' });
  const [pagina] = mapa.seguir(MAPA);
  assert.equal(pagina.ler(`<script type="application/ld+json">${JSON.stringify(ev)}</script>`).length, 1);
  assert.deepEqual(pagina.ler('<html></html>'), []);
});
