// Cliente da função "eventos". Qualquer resposta estranha vira um ErroApi com tipo claro, nunca tela quebrada.
import { API_URL } from './config.js?v=dev';

export class ErroApi extends Error {
  /** @param {'sessao'|'rede'|'servidor'|'formato'} tipo */
  constructor(tipo, mensagem) {
    super(mensagem ?? tipo);
    this.tipo = tipo;
  }
}

const CATEGORIAS = ['evento', 'encontro', 'palestra'];

/** Confere o formato antes de desenhar. */
export function dadosValidos(d) {
  if (!d || typeof d !== 'object') return false;
  if (!['catalogo', 'marcas', 'checklist', 'contatos'].every((k) => Array.isArray(d[k]))) return false;
  if (!d.usuario || typeof d.usuario.id !== 'string') return false;
  return d.catalogo.every((e) => e && typeof e.slug === 'string' && typeof e.nome === 'string' && CATEGORIAS.includes(e.categoria));
}

/** POST /ocultar (ou /mostrar, para desfazer) um achado deste usuário. Lança ErroApi (sessao, rede ou servidor). */
export async function ocultarAchado(token, id, { desfazer = false, fetchFn = fetch, url = API_URL } = {}) {
  let r;
  try {
    r = await fetchFn(`${url}/${desfazer ? 'mostrar' : 'ocultar'}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ErroApi('rede');
  }
  if (r.status === 401) throw new ErroApi('sessao');
  if (!r.ok) throw new ErroApi('servidor');
}

/** GET /dados com o token do usuário. Lança ErroApi (sessao, rede, servidor ou formato). */
export async function buscarDados(token, { fetchFn = fetch, url = API_URL } = {}) {
  let r;
  try {
    r = await fetchFn(`${url}/dados`, {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ErroApi('rede');
  }
  if (r.status === 401) throw new ErroApi('sessao');
  if (!r.ok) throw new ErroApi('servidor');
  let dados;
  try {
    dados = await r.json();
  } catch {
    throw new ErroApi('formato');
  }
  if (!dadosValidos(dados)) throw new ErroApi('formato');
  return dados;
}
