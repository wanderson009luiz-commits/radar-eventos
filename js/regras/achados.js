// Achados da busca automática (sites e notícias): o que mostrar, em que ordem e com que texto. Só texto puro.
import { faixaDatas } from './datas.js?v=dev';
import { cidadeUf, linkSeguro } from './formato.js?v=dev';
import { podeAdicionarNaAgenda, urlGoogleAgenda } from './agenda.js?v=dev';

const MESES_ABREV = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const ROTULO_CATEGORIA = { evento: 'Evento', encontro: 'Encontro', palestra: 'Palestra' };
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const DOIS_DIAS = 48 * 3_600_000;

/** Momento de um carimbo do banco ('2026-12-26T09:00:12.345678+00:00') em milissegundos, ou 0. */
export function momento(texto) {
  const t = Date.parse(String(texto ?? '').replace(/(\.\d{3})\d+/, '$1'));
  return Number.isNaN(t) ? 0 : t;
}

const fimDe = (a) => (DATA.test(a.data_fim ?? '') ? a.data_fim : a.data_inicio);

/** Só o que dá para desenhar com segurança (id, título, link https) e que ainda não passou. */
export function achadosValidos(lista, hoje) {
  return (Array.isArray(lista) ? lista : []).filter((a) => a
    && typeof a.id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(a.id)
    && typeof a.titulo === 'string' && a.titulo.trim()
    && linkSeguro(a.url)?.startsWith('https://')
    && (!DATA.test(a.data_inicio ?? '') || fimDe(a) >= hoje));
}

/** O achado com cara de evento, para o botão "Add à agenda" (sempre "data a confirmar"). */
export function comoEvento(a) {
  return {
    slug: `achado-${a.id}`, nome: a.titulo, data_inicio: DATA.test(a.data_inicio ?? '') ? a.data_inicio : null,
    data_fim: DATA.test(a.data_fim ?? '') ? a.data_fim : null, data_confirmada: false,
    cidade: a.cidade ?? null, uf: a.uf ?? null, pais: 'BR', fonte_url: a.url,
  };
}

/** Novo: chegou depois da última visita a esta aba; sem visita anterior, nas últimas 48 horas. */
export function ehNovo(a, vistoEm, agora = Date.now()) {
  const desde = momento(vistoEm) || agora - DOIS_DIAS;
  return momento(a.achado_em) > desde;
}

/** Novos primeiro; dentro de cada grupo, os de PE e do Nordeste (mais pontos) e depois os mais recentes. */
export function ordenarAchados(lista, vistoEm, agora = Date.now()) {
  return [...lista].sort((a, b) => (ehNovo(b, vistoEm, agora) - ehNovo(a, vistoEm, agora))
    || (Number(b.pontos) || 0) - (Number(a.pontos) || 0)
    || momento(b.achado_em) - momento(a.achado_em)
    || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR'));
}

/** Tudo o que o cartão do achado mostra. */
export function dadosDoAchado(a, hoje, vistoEm, agora = Date.now()) {
  const ev = comoEvento(a);
  const temData = ev.data_inicio !== null;
  const repete = typeof a.recorrencia === 'string' ? a.recorrencia.trim().slice(0, 120) : '';
  const [, mes, dia] = temData ? ev.data_inicio.split('-') : [];
  const publicado = DATA.test(a.publicado_em ?? '') ? `${a.publicado_em.slice(8)}/${a.publicado_em.slice(5, 7)}` : '';
  const local = a.cidade || a.uf ? cidadeUf({ cidade: a.cidade, uf: a.uf }) : '';
  return {
    id: a.id,
    slug: ev.slug,
    titulo: a.titulo,
    url: linkSeguro(a.url),
    categoria: ROTULO_CATEGORIA[a.categoria] ? a.categoria : 'evento',
    categoriaRotulo: ROTULO_CATEGORIA[a.categoria] ?? 'Evento',
    novo: ehNovo(a, vistoEm, agora),
    dia: temData ? String(Number(dia)) : repete ? '↻' : '?',
    mes: temData ? MESES_ABREV[Number(mes) - 1] : repete ? 'REPETE' : 'SEM DATA',
    quando: [temData && `Data citada: ${faixaDatas(ev.data_inicio, ev.data_fim)}`, repete && `Se repete: ${repete}`].filter(Boolean).join(' · ')
      || 'Data não encontrada: abra para ver',
    onde: [local, a.fonte, publicado && `publicado em ${publicado}`].filter(Boolean).join(' · '),
    evento: ev,
    agendaUrl: temData && podeAdicionarNaAgenda(ev, hoje) ? urlGoogleAgenda(ev) : null,
  };
}

/** 'Busca automática: hoje às 06:00 · 9 fontes · 4 novidades' (horário de Recife). */
export function textoDaBusca(busca, agora = new Date()) {
  const t = momento(busca?.quando);
  if (!t) return 'Busca automática: todo dia às 6h.';
  const fmt = (d, o) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', ...o }).format(d);
  const data = new Date(t);
  const dia = fmt(data, { day: '2-digit', month: '2-digit' });
  const quando = dia === fmt(agora, { day: '2-digit', month: '2-digit' }) ? 'hoje' : dia;
  const fontes = Number(busca.fontes_ok) || 0;
  const novos = (Number(busca.achados_novos) || 0) + (Number(busca.eventos_novos) || 0);
  return [
    `Busca automática: ${quando} às ${fmt(data, { hour: '2-digit', minute: '2-digit' })}`,
    fontes ? `${fontes} ${fontes === 1 ? 'fonte' : 'fontes'}` : '',
    novos === 1 ? '1 novidade' : novos > 1 ? `${novos} novidades` : 'nada novo',
  ].filter(Boolean).join(' · ');
}
