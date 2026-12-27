// O que um link é (post, página de conteúdo, perfil, busca, loja) e quando o post foi publicado, quando o próprio
// endereço carrega essa data (o número do post no Instagram, no X e no TikTok começa pelo relógio). Sem rede.

const ALFABETO_INSTAGRAM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MARCO_INSTAGRAM = 1_314_220_021_721n;
const MARCO_X = 1_288_834_974_657n;

// Sites que nunca trazem convite de evento: venda de carro, aluguel, passagem, vaga, curso, vídeo solto.
const SITES_FORA = [
  'youtube.com', 'youtu.be', 'olx.com.br', 'webmotors.com.br', 'mercadolivre.com.br', 'mobiauto.com.br', 'icarros.com.br',
  'kavak.com', 'localiza.com', 'movida.com.br', 'unidas.com.br', 'rentcars.com', 'skyscanner.com.br', 'kayak.com.br',
  'decolar.com', 'booking.com', 'tripadvisor.com.br', 'voeazul.com.br', 'latamairlines.com', 'voegol.com.br',
  'reclameaqui.com.br', 'linkedin.com', 'hotmart.com', 'udemy.com', 'indeed.com', 'vagas.com.br', 'catho.com.br',
  'infojobs.com.br', 'glassdoor.com.br', 'wikipedia.org', 'amazon.com.br', 'shopee.com.br', 'magazineluiza.com.br',
  'waze.com', 'pinterest.com', 'kwai.com',
];

function partes(url) {
  try {
    const u = new URL(String(url));
    return { protocolo: u.protocol, site: u.hostname.toLowerCase().replace(/^(?:www|m|mobile|pt-br|web)\./, ''), caminho: u.pathname };
  } catch {
    return null;
  }
}

const eSite = (site, dominio) => site === dominio || site.endsWith(`.${dominio}`);

/** 'AAAA-MM-DD' no horário de Recife (UTC-3) se o carimbo faz sentido, senão null. */
function dia(ms) {
  if (ms < 1_325_376_000_000n || ms > BigInt(Date.now()) + 172_800_000n) return null; // antes de 2012 ou no futuro
  return new Date(Number(ms) - 3 * 3_600_000).toISOString().slice(0, 10);
}

/** Quando o post foi publicado, lido do endereço; null se o endereço não carrega isso. */
export function dataDoLink(url) {
  const p = partes(url);
  if (!p) return null;
  if (eSite(p.site, 'instagram.com')) {
    const m = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{6,})/.exec(p.caminho);
    if (!m) return null;
    let numero = 0n;
    for (const letra of m[1].slice(0, 11)) numero = numero * 64n + BigInt(ALFABETO_INSTAGRAM.indexOf(letra));
    return dia((numero >> 23n) + MARCO_INSTAGRAM);
  }
  if (eSite(p.site, 'x.com') || eSite(p.site, 'twitter.com')) {
    const m = /\/status\/(\d{15,20})/.exec(p.caminho);
    return m ? dia((BigInt(m[1]) >> 22n) + MARCO_X) : null;
  }
  if (eSite(p.site, 'tiktok.com')) {
    const m = /\/video\/(\d{15,20})/.exec(p.caminho);
    return m ? dia((BigInt(m[1]) >> 32n) * 1000n) : null;
  }
  return null;
}

// Em rede social só vale o post (ou o evento): perfil, busca e página de login não são achado.
const SO_POSTS = [
  ['instagram.com', /^\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/[A-Za-z0-9_-]{6,}/],
  ['facebook.com', /^\/(?:events\/\d|[^/]+\/(?:posts|videos|photos)\/|groups\/[^/]+\/(?:posts|permalink)\/|photo(?:\.php|\/|$)|reel\/|watch(?:\/|$)|permalink\.php|story\.php|share\/)/],
  ['x.com', /^\/[^/]+\/status\/\d/],
  ['twitter.com', /^\/[^/]+\/status\/\d/],
  ['tiktok.com', /^\/@[^/]+\/video\/\d/],
  ['threads.net', /^\/@[^/]+\/post\//],
  ['threads.com', /^\/@[^/]+\/post\//],
];
const PAGINA_DE_LISTA = /\/(?:tag|tags|categoria|categorias|category|busca|search|popular|explore)(?:\/|$)/i;

/** Só interessa link https que leva a um post, um evento ou uma página de conteúdo. */
export function linkAceito(url) {
  const p = partes(url);
  if (!p || p.protocolo !== 'https:') return false;
  if (SITES_FORA.some((d) => eSite(p.site, d))) return false;
  const rede = SO_POSTS.find(([d]) => eSite(p.site, d));
  if (rede) return rede[1].test(p.caminho);
  return !PAGINA_DE_LISTA.test(p.caminho);
}
