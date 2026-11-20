// "Add à agenda": monta o link que abre o Google Agenda já preenchido com nome, data, local e descrição.
// É só um link: nada sai do site para o nosso servidor. Datas em texto 'AAAA-MM-DD', sem new Date().
import { somarDias, statusDe } from './datas.js?v=dev';
import { horarioTexto, instagramUrl, linkSeguro } from './formato.js?v=dev';

const BASE = 'https://calendar.google.com/calendar/render';
const FUSO_PADRAO = 'America/Sao_Paulo';
const MAX_DESCRICAO = 900;
const MAX_LINK = 4000;

const compacta = (data) => data.replaceAll('-', '');

/** '18:00' ou '18:00:00' vira '180000'; texto fora do formato vira ''. */
function horaCompacta(texto) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(texto ?? '').trim());
  if (!m) return '';
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3] ?? 0);
  if (h > 23 || min > 59 || s > 59) return '';
  return `${String(h).padStart(2, '0')}${m[2]}${String(s).padStart(2, '0')}`;
}

/** Só aceita nome de fuso no formato do IANA ('America/Recife'); qualquer outra coisa cai no fuso padrão. */
function fusoValido(fuso) {
  const f = String(fuso ?? '').trim();
  return /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(f) ? f : FUSO_PADRAO;
}

/**
 * Datas do pedido ao Google. Um dia com início e fim (fim depois do início) vira evento com horário.
 * O resto vira dia inteiro: o Google conta o fim de dia inteiro como exclusivo, então vale o dia seguinte ao último.
 * Vários dias com horário não viram um evento contínuo (seria 33 h no Recife Drift Show): o horário vai na descrição.
 */
function datasDoPedido(ev) {
  const inicio = somarDias(ev.data_inicio, 0); // lança RangeError se a data for inválida
  const fim = ev.data_fim && ev.data_fim >= inicio ? somarDias(ev.data_fim, 0) : inicio;
  const horaIni = horaCompacta(ev.hora_inicio);
  const horaFim = horaCompacta(ev.hora_fim);
  if (fim === inicio && horaIni && horaFim && horaFim > horaIni) {
    return { dates: `${compacta(inicio)}T${horaIni}/${compacta(inicio)}T${horaFim}`, ctz: fusoValido(ev.fuso) };
  }
  return { dates: `${compacta(inicio)}/${compacta(somarDias(fim, 1))}`, ctz: null };
}

/** Corta por caractere (não por unidade UTF-16), para nunca partir um emoji ao meio. */
function cortar(texto, max) {
  const letras = Array.from(texto);
  if (letras.length <= max) return texto;
  if (max < 2) return max === 1 ? '…' : '';
  return `${letras.slice(0, max - 1).join('').trimEnd()}…`;
}

const soHttps = (url) => {
  const seguro = linkSeguro(url);
  return seguro?.startsWith('https://') ? seguro : null;
};

function descricao(ev) {
  const linhas = [];
  if (!ev.data_confirmada) linhas.push('ATENÇÃO: a data ainda não foi confirmada pelo organizador. Confira antes de ir.');
  if (ev.fontes_divergem) linhas.push('As fontes divergem sobre a data. Confira antes de ir.');
  const horario = horarioTexto(ev);
  if (horario) linhas.push(`Horário: ${horario}`);
  const preco = String(ev.preco_texto ?? '').trim() || (ev.gratuito ? 'Gratuito' : '');
  if (preco) linhas.push(`Preço: ${preco}`);
  const oficial = soHttps(ev.link_oficial);
  const ingresso = soHttps(ev.link_ingresso);
  const instagram = instagramUrl(ev.instagram);
  if (oficial) linhas.push(`Site oficial: ${oficial}`);
  if (ingresso && ingresso !== oficial) linhas.push(`Ingressos: ${ingresso}`);
  if (instagram) linhas.push(`Instagram: ${instagram}`);
  linhas.push('Salvo pelo Radar de Eventos.');
  return cortar(linhas.join('\n'), MAX_DESCRICAO);
}

/** Endereço e cidade como o mapa entende ('Centro de Convenções, Olinda - PE'); vazio se não há nada útil. */
function localParaOMapa(ev) {
  const endereco = String(ev.local_endereco ?? '').trim();
  const cidade = String(ev.cidade ?? '').trim();
  const uf = String(ev.uf ?? '').trim();
  const pais = String(ev.pais || 'BR').trim();
  let lugar;
  if (pais === 'BR') lugar = cidade ? (uf ? `${cidade} - ${uf}` : cidade) : '';
  else lugar = cidade ? `${cidade}, ${pais}` : pais;
  return [endereco, lugar].filter(Boolean).join(', ');
}

/** Link do Google Agenda para o evento, ou null se não houver data válida (nunca lança: não pode quebrar a lista). */
export function urlGoogleAgenda(ev) {
  try {
    const nome = String(ev?.nome ?? '').trim();
    if (!nome || !ev.data_inicio) return null;
    const { dates, ctz } = datasDoPedido(ev);
    const local = localParaOMapa(ev);
    const montar = (detalhes) => {
      const url = new URL(BASE);
      url.searchParams.set('action', 'TEMPLATE');
      url.searchParams.set('text', ev.data_confirmada ? nome : `${nome} (data a confirmar)`);
      url.searchParams.set('dates', dates);
      if (ctz) url.searchParams.set('ctz', ctz);
      if (detalhes) url.searchParams.set('details', detalhes);
      if (local) url.searchParams.set('location', local);
      return url.toString();
    };
    // Emoji e acento incham o link (um emoji vira 12 caracteres): passou do limite, encurta só a descrição, pelo fim.
    let detalhes = descricao(ev);
    let link = montar(detalhes);
    while (link.length > MAX_LINK && detalhes) {
      detalhes = cortar(detalhes, Math.floor(Array.from(detalhes).length * 0.8));
      link = montar(detalhes);
    }
    return link;
  } catch {
    return null;
  }
}

/** O botão só aparece para o que vai acontecer ou está acontecendo, e só se o link existe. */
export function podeAdicionarNaAgenda(ev, hoje) {
  const status = statusDe(ev, hoje);
  return (status === 'futuro' || status === 'acontecendo') && urlGoogleAgenda(ev) !== null;
}
