// Regras de data do Radar de Eventos. Tudo em texto 'AAAA-MM-DD'.
// Nunca usar new Date('AAAA-MM-DD'): o navegador lê como UTC e mostra o dia anterior no Brasil.

const FUSO = 'America/Sao_Paulo';
const DIA_MS = 86_400_000;

function deMs(ms) {
  const dt = new Date(ms);
  const p = (n, t) => String(n).padStart(t, '0');
  return `${p(dt.getUTCFullYear(), 4)}-${p(dt.getUTCMonth() + 1, 2)}-${p(dt.getUTCDate(), 2)}`;
}

function partes(data) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(data ?? ''));
  if (!m) throw new RangeError(`data inválida: ${data}`);
  const a = Number(m[1]);
  const mes = Number(m[2]);
  const d = Number(m[3]);
  if (deMs(Date.UTC(a, mes - 1, d)) !== data) throw new RangeError(`data inexistente: ${data}`);
  return { a, m: mes, d };
}

function utc(data) {
  const { a, m, d } = partes(data);
  return Date.UTC(a, m - 1, d);
}

const dd = (n) => String(n).padStart(2, '0');

/** Data de hoje em America/Sao_Paulo. */
export function hojeSP(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

/** Hora de agora em America/Sao_Paulo, 'HH:MM' de 00:00 a 23:59. */
export function horaSP(agora = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(agora);
}

export function somarDias(data, n) {
  return deMs(utc(data) + n * DIA_MS);
}

/** 0 = domingo ... 6 = sábado. */
export function diaDaSemana(data) {
  return new Date(utc(data)).getUTCDay();
}

/** Quantos dias `data` está à frente de `hoje` (negativo se já passou). */
export function diasAte(data, hoje) {
  return Math.round((utc(data) - utc(hoje)) / DIA_MS);
}

/** '20 a 22/11/2026', '28 e 29/11/2026', '28/11 a 02/12/2026', '30/12/2026 a 02/01/2027', '26/11/2026'. */
export function faixaDatas(inicio, fim) {
  const a = partes(inicio);
  if (!fim || fim === inicio) return `${dd(a.d)}/${dd(a.m)}/${a.a}`;
  const b = partes(fim);
  if (a.a === b.a && a.m === b.m) {
    const conector = b.d === a.d + 1 ? 'e' : 'a';
    return `${dd(a.d)} ${conector} ${dd(b.d)}/${dd(b.m)}/${b.a}`;
  }
  if (a.a === b.a) return `${dd(a.d)}/${dd(a.m)} a ${dd(b.d)}/${dd(b.m)}/${b.a}`;
  return `${dd(a.d)}/${dd(a.m)}/${a.a} a ${dd(b.d)}/${dd(b.m)}/${b.a}`;
}

/** cancelado, adiado e sem_data vêm de situacao_manual; o resto sai das datas. Sem data de fim vale a de início. */
export function statusDe(ev, hoje) {
  const manual = ev?.situacao_manual;
  if (manual === 'cancelado' || manual === 'adiado' || manual === 'sem_data') return manual;
  const inicio = ev?.data_inicio;
  if (!inicio) return 'sem_data';
  const fim = ev.data_fim || inicio;
  if (hoje < inicio) return 'futuro';
  if (hoje <= fim) return 'acontecendo';
  return 'passou';
}

/** '' | 'hoje' | 'amanhã' | 'faltam N dias' | 'acontecendo agora'. */
export function rotuloContagem(ev, hoje) {
  const status = statusDe(ev, hoje);
  if (status !== 'futuro' && status !== 'acontecendo') return '';
  const inicio = ev.data_inicio;
  if (inicio === hoje) return 'hoje';
  if (inicio < hoje) return 'acontecendo agora';
  const n = diasAte(inicio, hoje);
  return n === 1 ? 'amanhã' : `faltam ${n} dias`;
}
