// As fontes da busca automática. Cada "pedido" diz o endereço, como pedir e como ler a resposta em candidatos
// { url, titulo, resumo?, publicadoEm?, motor, fonte?, soCarro?, evento? }. Sem rede aqui: quem pede é varredura.js.
import { dataDoLink, linkAceito } from './links.js';
import { normalizar, palavras } from './filtros.js';
import { lerEventos, partesData } from './coleta.js';
import { extrairLocal } from './extrair.js';

const NOME_DO_CLIENTE = 'event-reader';
const NORDESTE = new Set(['PE', 'PB', 'AL', 'SE', 'BA', 'CE', 'RN', 'PI', 'MA']);

// ---------- o que procurar (buscas curtas: as longas trazem pouco) ----------
const WEB = [
  'encontro de carros Recife', 'encontro de carros antigos Pernambuco', 'encontro automotivo Caruaru Gravatá Garanhuns',
  'encontro de carros Petrolina', 'exposição de carros Recife shopping', 'palestra automotiva Recife', 'feira automotiva Pernambuco',
  'drift e arrancada Pernambuco', 'encontro de carros rebaixados e som automotivo Pernambuco', 'encontro de Fusca Opala Kombi Nordeste',
  'carros elétricos e híbridos evento Recife', 'encontro de carros João Pessoa', 'encontro de jipeiros 4x4 Pernambuco',
  'palestra de mecânica automotiva SENAI Recife',
];
const INSTAGRAM = ['encontro de carros Recife', 'encontro automotivo Pernambuco', 'encontro de carros antigos Caruaru', 'palestra automotiva mecânica Recife'];
const FACEBOOK = ['encontro de carros Recife'];
const REDES = ['encontro automotivo Recife', 'encontro de carros antigos Pernambuco', 'encontro de carros Caruaru'];
const NOTICIAS = ['carros antigos Recife', 'carros antigos Pernambuco', 'exposição de carros Recife', 'encontro de carros antigos', 'encontro automotivo Caruaru', 'drift Recife'];

// ---------- texto ----------
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
// Texto de fora: nenhuma expressão daqui pode custar mais que proporcional ao tamanho dele.
export function decodificar(texto) {
  return String(texto ?? '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&([a-z]+);/gi, (todo, nome) => ENTIDADES[nome.toLowerCase()] ?? todo)
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 'AAAA-MM-DD' (no horário de Recife, UTC-3) de uma data de publicação. Escrita sem fuso ou já num fuso do Brasil vale
 * como está; em horário de Londres ("Z", "GMT") volta três horas. O resultado não depende do fuso de quem roda.
 */
const COM_FUSO = /\d:\d{2}(?:\.\d+)?\s*(?:Z|GMT|UTC?|[+-]\d{2}:?\d{2})\b/i;
const iso = (texto) => {
  const s = String(texto ?? '').trim();
  const local = /^(\d{4}-\d{2}-\d{2})(?:T[\d:.]+(?:-0[2-5]:?00)?)?$/.exec(s)?.[1];
  const t = Date.parse(local ? `${local}T12:00:00Z` : s);
  if (Number.isNaN(t)) return null;
  if (local) return local;
  if (COM_FUSO.test(s)) return new Date(t - 3 * 3_600_000).toISOString().slice(0, 10);
  // Sem fuso, o texto foi lido como hora desta máquina: devolve o dia do mesmo jeito que foi escrito.
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- posts de rede social ----------
const REDE = /^https:\/\/(?:www\.|m\.)?(instagram\.com|facebook\.com|x\.com|twitter\.com|tiktok\.com|threads\.net|threads\.com)\//;
const PALAVRA_DE_EVENTO = /encontr|palestra|exposi|feira|festival|sal[aã]o|\bshow\b|drift|arrancada|carreata|passeio|congresso|car ?meet|\bfest\b|\bexpo\b/i;

/** A legenda sem o entulho da página (contagem de curtidas, "profile picture", convites para entrar) e sem hashtags. */
export function limparLegenda(texto) {
  return String(texto ?? '')
    .replace(/^.{0,120}?\d[\d.,]* likes?, \d[\d.,]* comments? - [\w.]+ (?:on|em) [^:"“]{4,40}:\s*["“]?/i, '')
    .replace(/[\w.\\]+(?:'|’)s profile picture/gi, '  ')
    .replace(/\b(?:Log In|Sign Up|View profile|Follow(?=\s)|Edited•)|Never miss a post.*$|Sign up for Instagram.*$|By continuing, you agree.*$/gi, '  ')
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1')
    .replace(/[ \t]{3,}/g, '  ')
    .trim();
}

const semGritos = (t) => {
  const letras = t.replace(/[^\p{L}]/gu, '');
  if (letras.length < 8 || letras.replace(/\p{Lu}/gu, '').length > letras.length * 0.3) return t;
  return t.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/(?<=\s)(De|Da|Do|Das|Dos|E|Em|No|Na|O|A)(?=\s)/g, (m) => m.toLowerCase())
    .replace(/\b(Pe|Pb|Al|Ce|Rn|Ba|Se|Pi|Ma)\b/g, (m) => m.toUpperCase());
};

const encurtar = (t, max = 90) => {
  const limpo = t.replace(/\s+/g, ' ').replace(/^[\s"“'*•|:–—-]+|[\s"”'*•|:–—-]+$/g, '').trim();
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max);
  return `${corte.slice(0, corte.lastIndexOf(' ') > 40 ? corte.lastIndexOf(' ') : max).trim()}...`;
};

/** Post de rede social: o título da página é o nome da conta; o que interessa está na legenda. */
export function tituloDaPostagem(titulo, legenda) {
  const original = String(titulo ?? '').replace(/\s+/g, ' ').trim();
  const daConta = /\(@[\w.]+\)/.test(original) || /^instagram\b/i.test(original);
  let limpo = original
    .replace(/\s*[•·|-]\s*(?:fotos e v[ií]deos (?:do|no) )?(?:instagram|facebook)\b.*$/i, '')
    .replace(/^.{0,60}?\bon Instagram:\s*/i, '')
    .replace(/^[^|]{2,40}\|\s*(?=.{15,})/, '');
  if (!daConta && PALAVRA_DE_EVENTO.test(limpo)) return encurtar(semGritos(limpo));
  const trechos = String(legenda ?? '')
    .split(/[\n\r]+|(?<=[.!?])\s+|\s{2,}|[•|]|\p{Extended_Pictographic}+|\s(?=DIAS? \d)/u)
    .map((t) => t.trim()).filter((t) => t.length >= 12);
  const escolhido = trechos.find((t) => PALAVRA_DE_EVENTO.test(t)) ?? (daConta ? trechos[0] : limpo);
  return encurtar(semGritos(escolhido ?? limpo ?? ''));
}

/** '@conta' de um post, quando a página ou o endereço dizem. */
function contaDe(titulo, texto, url) {
  const m = /\(@([\w.]{2,30})\)/.exec(titulo) ?? /comments? - ([\w.]{2,30}) (?:on|em) /i.exec(texto)
    ?? /instagram\.com\/([\w.]{2,30})\/(?:p|reel|reels|tv)\//.exec(url);
  return m ? `@${m[1]}` : null;
}

/** Resultado de buscador em candidato; null se o link não serve. */
export function candidatoDaBusca({ url, titulo: cru, texto: corpo, publicado }, motor) {
  if (!linkAceito(url)) return null;
  // Corta antes de qualquer tratamento: título e trecho úteis são curtos, o resto só custa tempo.
  const titulo = String(cru ?? '').slice(0, 500);
  const texto = String(corpo ?? '').slice(0, 5000);
  const rede = REDE.exec(url)?.[1];
  const base = { url, motor, publicadoEm: dataDoLink(url) ?? iso(publicado) };
  if (!rede) return { ...base, titulo: decodificar(titulo), resumo: decodificar(texto).slice(0, 1500) };
  const legenda = limparLegenda(texto);
  const conta = contaDe(String(titulo ?? ''), String(texto ?? ''), url);
  const nome = rede.replace(/\.(?:com|net)$/, '');
  return {
    ...base,
    titulo: tituloDaPostagem(titulo, legenda),
    resumo: legenda.replace(/\s+/g, ' ').slice(0, 1500),
    fonte: `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${conta ? ` ${conta}` : ''}`,
  };
}

const lerResultados = (motor) => (corpo) => (JSON.parse(corpo).results ?? [])
  .map((r) => candidatoDaBusca({ url: r.url, titulo: r.title, texto: r.snippet ?? r.content, publicado: r.published_at ?? r.published_date }, motor))
  .filter(Boolean);

// ---------- buscadores ----------
/** chaves: { keenable?, tavily? }. Sem chave usa o modo aberto de cada um. */
export function pedidosDeBusca({ hoje, chaves = {} }) {
  const desde = new Date(Date.parse(`${hoje}T12:00:00Z`) - 120 * 86_400_000).toISOString().slice(0, 10);
  const keenable = (q, site) => ({
    id: `keenable:${site ? `${site}:` : ''}${q}`,
    motor: 'keenable',
    url: chaves.keenable ? 'https://api.keenable.ai/v1/search' : 'https://api.keenable.ai/v1/search/public',
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(chaves.keenable ? { 'x-api-key': chaves.keenable } : { 'x-keenable-title': NOME_DO_CLIENTE }) },
      body: JSON.stringify({ query: q, max_results: 20, published_after: desde, ...(site ? { site } : {}) }),
    },
    ler: lerResultados('keenable'),
  });
  const tavily = (q) => ({
    id: `tavily:${q}`,
    motor: 'tavily',
    url: 'https://api.tavily.com/search',
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(chaves.tavily ? { authorization: `Bearer ${chaves.tavily}` } : { 'x-tavily-access-mode': 'keyless' }) },
      body: JSON.stringify({ query: q, search_depth: 'basic', country: 'brazil', max_results: 15, include_published_date: true, include_domains: ['instagram.com', 'facebook.com'] }),
    },
    ler: lerResultados('tavily'),
  });
  return [
    ...WEB.map((q) => keenable(q)),
    ...INSTAGRAM.map((q) => keenable(q, 'instagram.com')),
    ...FACEBOOK.map((q) => keenable(q, 'facebook.com')),
    ...REDES.map(tavily),
  ];
}

// ---------- feeds RSS ----------
/** Itens de um RSS: { titulo, link, publicado, resumo } já em texto puro. */
export function lerRss(xml) {
  return blocos(xml, 'item').map((bloco) => ({
    titulo: decodificar(campo(bloco, 'title').slice(0, 2000)),
    link: campo(bloco, 'link').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').trim(),
    publicado: campo(bloco, 'pubDate').trim(),
    resumo: decodificar(campo(bloco, 'description').slice(0, 20_000)),
  }));
}

// Leitura de XML sem expressão regular sobre o texto todo: o tempo cresce junto com o tamanho, mesmo com XML torto.
/** O que está dentro de cada <nome>…</nome>. */
function blocos(xml, nome) {
  return String(xml).split(`</${nome}>`).slice(0, -1)
    .map((pedaco) => {
      const i = pedaco.indexOf(`<${nome}>`);
      return i < 0 ? null : pedaco.slice(i + nome.length + 2);
    })
    .filter((b) => b !== null);
}

/** Conteúdo do primeiro <nome …>…</nome> do bloco; '' se não houver. */
function campo(bloco, nome) {
  for (let i = bloco.indexOf(`<${nome}`); i >= 0; i = bloco.indexOf(`<${nome}`, i + 1)) {
    if (!/^[\s>]/.test(bloco.charAt(i + nome.length + 1))) continue;
    const abre = bloco.indexOf('>', i);
    if (abre < 0) return '';
    const fecha = bloco.indexOf(`</${nome}>`, abre);
    return fecha < 0 ? '' : bloco.slice(abre + 1, fecha);
  }
  return '';
}

/** O link do Bing News é um redirecionador com o endereço de verdade em ?url=. */
export function linkDoBing(link) {
  try {
    const u = new URL(link);
    return u.hostname.endsWith('bing.com') ? u.searchParams.get('url') : link;
  } catch {
    return null;
  }
}

/** Mapa de notícias (sitemap) de um jornal: { titulo, link, publicado }. */
export function lerSitemapDeNoticias(xml) {
  return blocos(xml, 'url').map((bloco) => ({
    link: campo(bloco, 'loc').trim(),
    titulo: decodificar(campo(bloco, 'news:title').slice(0, 2000)),
    publicado: campo(bloco, 'news:publication_date').trim(),
  }));
}

const lerItens = (motor, itens, link = (l) => l) => itens
  .map((i) => candidatoDaBusca({ url: link(i.link), titulo: i.titulo, texto: i.resumo, publicado: i.publicado }, motor))
  .filter(Boolean);

export function pedidosDeNoticias() {
  return [
    ...NOTICIAS.map((q) => ({
      id: `bing:${q}`,
      motor: 'bing',
      url: `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=pt-BR&setlang=pt-BR`,
      robots: true,
      ler: (corpo) => lerItens('bing', lerRss(corpo), (l) => linkDoBing(l)?.replace(/^http:/, 'https:')),
    })),
    // Jornais de Pernambuco: tudo o que saiu nos últimos dois dias; o filtro fica só com evento de carro.
    { id: 'folhape', motor: 'folhape', url: 'https://www.folhape.com.br/sitemap/news/', robots: true, ler: (c) => lerItens('folhape', lerSitemapDeNoticias(c)) },
    { id: 'portaldeprefeitura', motor: 'portaldeprefeitura', url: 'https://portaldeprefeitura.com.br/feed/', robots: true, ler: (c) => lerItens('portaldeprefeitura', lerRss(c)) },
  ];
}

// ---------- Maxicar: a agenda tem uma categoria por ano; o anúncio traz cidade, UF e data no título ----------
const MAXICAR = 'https://www.maxicar.com.br/wp-json/wp/v2';
const ANUNCIO = /^(.{6,}?),\s*([A-Z]{2})\s*[–—•|-]\s*((?:\d{1,2}[º°ª]?(?:\/\d{1,2})?\/?\s*(?:a|e|até)\s*)?\d{1,2}[º°ª]?\/\d{1,2}\/\d{4})\s*$/;

/** '24 a 26/10/2027', '23 e 24/5/2027', '31/7/ a 1º/8/2027' ou '13/7/2027' em { inicio, fim }; data impossível vira null. */
export function periodo(texto) {
  const limpo = String(texto).replace(/[º°ª]/g, '').replace(/\/\s*(?=(?:a|e|até)(?![a-z]))/, ' ').trim();
  const m = /^(?:(\d{1,2})(?:\/(\d{1,2}))?\s*(?:a|e|até)\s*)?(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(limpo);
  if (!m) return null;
  const montar = (a, mes, d) => {
    const s = `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const t = Date.parse(`${s}T12:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null;
  };
  const [, d1, mes1, d2, mes2, ano] = m;
  const fim = montar(Number(ano), mes2, d2);
  if (!fim || !d1) return fim ? { inicio: fim, fim: null } : null;
  let inicio = montar(Number(ano), mes1 ?? mes2, d1);
  if (inicio && inicio > fim) inicio = montar(Number(ano) - 1, mes1 ?? mes2, d1);
  return inicio ? { inicio, fim: inicio === fim ? null : fim } : null;
}

// O que vem depois do último "de" num nome de evento nem sempre é cidade ("de Veículos Antigos", "de Alagoas").
const NAO_E_CIDADE = /(?<![a-z])(?:carros?|veiculos?|antigos?|antigas?|classicos?|automoveis|automovel|fuscas?|opalas?|kombis?|amigos|clube|reliquias?)(?![a-z])|^(?:alagoas|pernambuco|paraiba|bahia|ceara|sergipe|piaui|maranhao|rio grande do norte|nordeste|brasil)$/;

/** "Nome – Cidade" ou "Encontro de Carros de Cidade": devolve [nome, cidade]. */
function nomeECidade(trecho, uf) {
  const partes = trecho.split(/\s+[–—-]\s+/);
  if (partes.length > 1) return [partes.slice(0, -1).join(' – '), partes.at(-1).trim()];
  const lugar = extrairLocal(`${trecho}, ${uf}`);
  if (lugar?.uf === uf && lugar.cidade && lugar.confianca !== 'baixa') return [trecho, lugar.cidade];
  const fim = /^.*\s(?:em|de)\s+(\p{Lu}.{1,50})$/u.exec(trecho)?.[1] ?? null;
  return [trecho, fim && !NAO_E_CIDADE.test(normalizar(fim)) ? fim : null];
}

/** Só o anúncio bem formado, de estado do Nordeste, vira candidato a evento; matéria solta é ignorada. */
export function anuncioDoMaxicar({ titulo, link }) {
  if (String(titulo ?? '').length > 300) return null;
  const m = ANUNCIO.exec(titulo);
  if (!m || !NORDESTE.has(m[2])) return null;
  const [nome, cidade] = nomeECidade(m[1].trim(), m[2]);
  const datas = periodo(m[3]);
  if (!datas || !palavras(nome).length) return null;
  return {
    url: link, titulo: nome.trim(), motor: 'maxicar', soCarro: true,
    evento: { data_inicio: datas.inicio, data_fim: datas.fim, uf: m[2], cidade },
  };
}

/** Primeiro descobre as categorias de ano (a deste ano em diante), depois pede os anúncios mais novos delas. */
export function pedidosDeAgenda({ hoje }) {
  const ano = Number(hoje.slice(0, 4));
  return [{
    id: 'maxicar:anos',
    motor: 'maxicar',
    url: `${MAXICAR}/categories?parent=2991&per_page=100&_fields=id,name`,
    robots: true,
    ler: () => [],
    seguir: (corpo) => {
      const ids = JSON.parse(corpo).filter((c) => /^\d{4}$/.test(c.name) && Number(c.name) >= ano).map((c) => Number(c.id)).filter(Number.isInteger);
      if (!ids.length) throw new Error('sem categoria de ano');
      return [{
        id: 'maxicar:eventos',
        motor: 'maxicar',
        url: `${MAXICAR}/posts?categories=${ids.join(',')}&per_page=100&_fields=link,title`,
        robots: true,
        ler: (c) => JSON.parse(c).map((p) => anuncioDoMaxicar({ titulo: decodificar(p.title?.rendered), link: p.link })).filter(Boolean),
      }];
    },
  }];
}

// ---------- AutoGarage Clássicos: agenda dos clubes; o mapa do site lista os eventos com a data no fim do endereço ----------
const AUTOGARAGE = 'https://autogarageclassicos.com.br';
const EVENTO_DO_MAPA = /<url>\s*<loc>(https:\/\/autogarageclassicos\.com\.br\/eventos\/[^<\s]+?-(\d{2})-(\d{2})-(\d{4}))<\/loc>\s*<lastmod>([^<\s]+)<\/lastmod>/g;

/** Endereços de eventos ainda por vir que o site criou ou mudou nos últimos `dias`, os mais mexidos primeiro. */
export function paginasNovas(xml, { hoje, dias }) {
  const desde = new Date(Date.parse(`${hoje}T00:00:00Z`) - dias * 86_400_000).toISOString();
  return [...String(xml).matchAll(EVENTO_DO_MAPA)]
    .map(([, url, d, m, a, mexido]) => ({ url, data: `${a}-${m}-${d}`, mexido }))
    .filter((p) => p.data >= hoje && p.mexido >= desde)
    .sort((x, y) => y.mexido.localeCompare(x.mexido) || x.data.localeCompare(y.data) || x.url.localeCompare(y.url))
    .map((p) => p.url);
}

/** Evento (JSON-LD) de uma página em candidato; só o que for do Nordeste e tiver data. */
export function candidatoDoEvento(ev, url) {
  const endereco = ev?.location?.address ?? {};
  const uf = String(endereco.addressRegion ?? '').trim().toUpperCase();
  const inicio = partesData(ev?.startDate);
  if (!ev?.name || !NORDESTE.has(uf) || !inicio) return null;
  const fim = partesData(ev.endDate);
  return {
    url,
    titulo: decodificar(ev.name),
    resumo: decodificar(ev.description).slice(0, 1000),
    motor: 'autogarage',
    soCarro: true,
    evento: {
      data_inicio: inicio.data,
      data_fim: fim && fim.data > inicio.data ? fim.data : null,
      hora_inicio: inicio.hora,
      uf,
      cidade: String(endereco.addressLocality ?? '').trim() || null,
      local_endereco: String(ev.location?.name ?? '').trim() || null,
      cancelado: /EventCancelled/.test(String(ev.eventStatus ?? '')),
    },
  };
}

/** `dias`: janela de novidade (3 no dia a dia; grande na primeira carga, feita em partes com `pular`). */
export function pedidosDeCalendario({ hoje, dias = 3, pular = 0, limite = 60 }) {
  return [{
    id: 'autogarage:mapa',
    motor: 'autogarage',
    url: `${AUTOGARAGE}/sitemap.xml`,
    robots: true,
    ler: () => [],
    seguir: (xml) => paginasNovas(xml, { hoje, dias }).slice(pular, pular + limite).map((url) => ({
      id: `autogarage:${url.split('/').pop()}`,
      motor: 'autogarage',
      url,
      robots: true,
      ler: (html) => lerEventos(html).slice(0, 1).map((ev) => candidatoDoEvento(ev, url)).filter(Boolean),
    })),
  }];
}
