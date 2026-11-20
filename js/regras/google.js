// Regras do Google Agenda, puras e sem rede: link de autorização, leitura do retorno, evento da API, lembretes e erros.
// Fluxo: o site manda a pessoa ao Google (fluxo implícito), o Google volta em google-retorno.html com o token depois
// do #, e o site salva o evento direto pela API do Calendar, já com os avisos de 3 dias e de 1 dia antes.
import { planoDoEvento } from './agenda.js?v=dev';

export const ESCOPO_AGENDA = 'https://www.googleapis.com/auth/calendar.events';
export const AVISOS_DIAS = Object.freeze([3, 1]);

const HORA_DO_AVISO = 9; // evento de dia inteiro: o aviso toca às 9h do dia
const COR_AMARELO = '5'; // "Banana" no Google Agenda, o amarelo do app
const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const MARGEM_MS = 60_000; // token que vence em menos de 1 minuto já não vale

/** Texto aleatório de 32 caracteres hexadecimais, para o parâmetro state (protege contra retorno forjado). */
export function novoState(bytes = crypto.getRandomValues(new Uint8Array(16))) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Link da tela de autorização do Google (fluxo implícito: o token volta depois do # do endereço de retorno). */
export function urlAutorizacao({ clientId, redirectUri, state, escopo = ESCOPO_AGENDA }) {
  if (!clientId || !redirectUri || !state) throw new RangeError('faltam clientId, redirectUri ou state');
  const url = new URL(AUTORIZAR);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'token');
  url.searchParams.set('scope', escopo);
  url.searchParams.set('state', state);
  url.searchParams.set('include_granted_scopes', 'true');
  return url.toString();
}

/**
 * Lê o que o Google devolveu depois do #. Devolve { ok: true, token, expiraEm, state } ou { ok: false, motivo, state }.
 * motivo: 'negado' (a pessoa recusou), 'sem_permissao' (voltou sem a permissão da agenda), 'invalido' (resto).
 */
export function lerRetorno(hash, { escopo = ESCOPO_AGENDA, agora = Date.now() } = {}) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const state = p.get('state') ?? '';
  const erro = p.get('error');
  if (erro) return { ok: false, motivo: erro === 'access_denied' ? 'negado' : 'invalido', state };
  const token = p.get('access_token') ?? '';
  const segundos = Number(p.get('expires_in'));
  const valido = /^[A-Za-z0-9._~+/=-]{10,4096}$/.test(token)
    && (p.get('token_type') ?? '').toLowerCase() === 'bearer'
    && Number.isInteger(segundos) && segundos >= 1 && segundos <= 86_400;
  if (!valido) return { ok: false, motivo: 'invalido', state };
  if (!(p.get('scope') ?? '').split(/\s+/).includes(escopo)) return { ok: false, motivo: 'sem_permissao', state };
  return { ok: true, token, expiraEm: agora + segundos * 1000, state };
}

export function tokenValido(tok, agora = Date.now()) {
  return Boolean(tok) && typeof tok.token === 'string' && tok.token.length > 0
    && Number.isFinite(tok.expiraEm) && tok.expiraEm - MARGEM_MS > agora;
}

/**
 * Id do evento no Google: 'radar' + 40 hexadecimais (o Google só aceita a-v e 0-9, de 5 a 1024 caracteres).
 * Sai do slug e das datas, então tocar duas vezes no mesmo evento nunca cria dois: o Google responde 409.
 */
export async function idDoEvento(ev) {
  const base = [ev.slug ?? ev.nome ?? '', ev.data_inicio ?? '', ev.data_fim ?? ''].join('|');
  const resumo = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base)));
  return `radar${Array.from(resumo.slice(0, 20), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Avisos 3 dias e 1 dia antes. Os minutos contam do começo do evento. Dia inteiro começa à meia-noite, então
 * 'n dias antes, às 9h' são n*1440 - 9*60 minutos. Com horário, o aviso toca na mesma hora do evento.
 */
export function lembretes(plano) {
  return AVISOS_DIAS.map((dias) => ({
    method: 'popup',
    minutes: plano.horario ? dias * 1440 : dias * 1440 - HORA_DO_AVISO * 60,
  }));
}

/** 'Avisos 3 dias e 1 dia antes, às 9h.' (dia inteiro) ou '... na hora do evento.' (com horário). */
export function textoDosAvisos(plano) {
  const dias = AVISOS_DIAS.map((d) => (d === 1 ? '1 dia' : `${d} dias`)).join(' e ');
  return `Avisos ${dias} antes, ${plano.horario ? 'na hora do evento' : `às ${HORA_DO_AVISO}h`}.`;
}

/** Corpo do evento para a API do Google Agenda (events.insert), ou null se o evento não tem data válida. */
export function corpoDoEvento(ev, id) {
  const plano = planoDoEvento(ev);
  if (!plano) return null;
  const { horario, dia } = plano;
  const corpo = {
    id,
    status: 'confirmed',
    summary: plano.titulo,
    description: plano.descricao,
    colorId: COR_AMARELO,
    start: horario ? { dateTime: `${horario.dia}T${horario.de}`, timeZone: horario.fuso } : { date: dia.inicio },
    end: horario ? { dateTime: `${horario.dia}T${horario.ate}`, timeZone: horario.fuso } : { date: dia.fimExclusivo },
    reminders: { useDefault: false, overrides: lembretes(plano) },
  };
  if (plano.local) corpo.location = plano.local;
  return corpo;
}

// ---------- erros ----------

export class ErroGoogle extends Error {
  constructor(tipo, detalhe = '') {
    super(tipo);
    this.name = 'ErroGoogle'; // quem trata erro confere o nome e o tipo, não instanceof (o módulo pode ser carregado com ?v= diferente)
    this.tipo = tipo;
    this.detalhe = detalhe;
  }
}

/** Resposta de erro da API do Calendar (status + corpo já lido, que pode vir vazio) vira um ErroGoogle com tipo. */
export function erroDaResposta(status, corpo) {
  const e = corpo?.error ?? {};
  const motivo = String(e.errors?.[0]?.reason ?? e.status ?? '');
  if (status === 401) return new ErroGoogle('auth', motivo);
  if (status === 403) {
    if (/accessNotConfigured|SERVICE_DISABLED/.test(`${motivo} ${JSON.stringify(e.details ?? '')}`)) return new ErroGoogle('api_desligada', motivo);
    if (/rateLimit|quota/i.test(motivo)) return new ErroGoogle('limite', motivo);
    return new ErroGoogle('permissao', motivo);
  }
  if (status === 429) return new ErroGoogle('limite', motivo);
  if (status === 400) return new ErroGoogle('invalido', motivo);
  if (status >= 500) return new ErroGoogle('servidor', motivo);
  return new ErroGoogle('inesperado', `${status} ${motivo}`.trim());
}

const MENSAGENS = {
  negado: 'Você não autorizou o Google Agenda. Toque de novo para tentar.',
  sem_permissao: 'Faltou marcar a permissão da agenda no Google. Toque de novo e deixe a opção marcada.',
  estado: 'A resposta do Google não confere. Tente de novo.',
  armazenamento: 'O navegador bloqueou o armazenamento do site, então não dá para ligar o Google. Use o link para abrir no Google Agenda.',
  auth: 'O Google não aceitou o acesso. Tente de novo.',
  api_desligada: 'A Google Calendar API está desligada no projeto do Google Cloud.',
  permissao: 'O Google recusou salvar nesta agenda.',
  limite: 'O Google pediu para esperar. Tente de novo em 1 minuto.',
  rede: 'Sem conexão com o Google agora.',
  invalido: 'O Google não aceitou os dados deste evento.',
  servidor: 'O Google está com problema agora. Tente de novo.',
  inesperado: 'Não deu certo. Tente de novo.',
};

/** Frase em português para o tipo de erro (texto ou ErroGoogle). */
export function mensagemDoErro(erro) {
  const tipo = typeof erro === 'string' ? erro : erro?.tipo;
  return MENSAGENS[tipo] ?? MENSAGENS.inesperado;
}
