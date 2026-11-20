import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AVISOS_DIAS, ESCOPO_AGENDA, ErroGoogle, corpoDoEvento, erroDaResposta, idDoEvento, lembretes, lerRetorno, mensagemDoErro, novoState, textoDosAvisos, tokenValido, urlAutorizacao,
} from '../js/regras/google.js';
import { planoDoEvento } from '../js/regras/agenda.js';

const seed = JSON.parse(readFileSync(new URL('../supabase/seed/dados-iniciais.json', import.meta.url), 'utf8'));
const BASE = { slug: 'encontro-de-teste', nome: 'Encontro de Teste', categoria: 'encontro', uf: 'PE', cidade: 'Recife', data_confirmada: true };
const AGORA = Date.parse('2026-11-20T15:00:00Z');
const TOKEN = 'ya29.a0AfH6SMBx-fake_token.123456789';
const CLIENTE = '123456-abc.apps.googleusercontent.com';
const RETORNO = 'https://x.github.io/radar-eventos/google-retorno.html';

// ---------- link de autorização ----------

test('novoState: 32 caracteres hexadecimais, e dois estados nunca são iguais', () => {
  assert.equal(novoState(Uint8Array.from({ length: 16 }, (_, i) => i)), '000102030405060708090a0b0c0d0e0f');
  const a = novoState();
  const b = novoState();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, b);
});

test('urlAutorizacao: fluxo implícito do Google, só com a permissão de eventos da agenda', () => {
  const u = new URL(urlAutorizacao({ clientId: CLIENTE, redirectUri: RETORNO, state: 'abc123' }));
  assert.equal(`${u.origin}${u.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('client_id'), CLIENTE);
  assert.equal(u.searchParams.get('redirect_uri'), RETORNO);
  assert.equal(u.searchParams.get('response_type'), 'token');
  assert.equal(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/calendar.events');
  assert.equal(u.searchParams.get('state'), 'abc123');
  assert.equal(ESCOPO_AGENDA, 'https://www.googleapis.com/auth/calendar.events');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['client_id', 'include_granted_scopes', 'redirect_uri', 'response_type', 'scope', 'state']);
});

test('urlAutorizacao: sem ID do cliente, sem endereço de retorno ou sem state não monta o link', () => {
  const completo = { clientId: CLIENTE, redirectUri: RETORNO, state: 's' };
  for (const faltando of ['clientId', 'redirectUri', 'state']) assert.throws(() => urlAutorizacao({ ...completo, [faltando]: '' }), RangeError, faltando);
});

// ---------- retorno do Google (o que vem depois do # do endereço) ----------

const bom = (extra = '') => `#access_token=${TOKEN}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(ESCOPO_AGENDA)}&state=abc${extra}`;

test('lerRetorno: retorno bom devolve token, validade e state; o # do começo é opcional', () => {
  assert.deepEqual(lerRetorno(bom(), { agora: AGORA }), { ok: true, token: TOKEN, expiraEm: AGORA + 3_599_000, state: 'abc' });
  assert.equal(lerRetorno(bom().slice(1), { agora: AGORA }).ok, true);
  assert.equal(lerRetorno(bom('&authuser=0&prompt=none'), { agora: AGORA }).ok, true, 'parâmetros a mais são ignorados');
  const comOutraPermissao = `#access_token=${TOKEN}&token_type=bearer&expires_in=3000&scope=${encodeURIComponent(`openid ${ESCOPO_AGENDA}`)}&state=abc`;
  assert.equal(lerRetorno(comOutraPermissao, { agora: AGORA }).ok, true, 'a permissão da agenda pode vir junto de outras');
});

test('lerRetorno: recusa vira negado, outro erro vira inválido, e o state sempre volta', () => {
  assert.deepEqual(lerRetorno('#error=access_denied&state=xyz', { agora: AGORA }), { ok: false, motivo: 'negado', state: 'xyz' });
  assert.deepEqual(lerRetorno('#error=invalid_scope&state=xyz', { agora: AGORA }), { ok: false, motivo: 'invalido', state: 'xyz' });
  assert.deepEqual(lerRetorno('', { agora: AGORA }), { ok: false, motivo: 'invalido', state: '' });
  assert.deepEqual(lerRetorno(undefined, { agora: AGORA }), { ok: false, motivo: 'invalido', state: '' });
});

test('lerRetorno: sem a permissão da agenda, token estranho, tipo errado ou validade absurda não passam', () => {
  const semAgenda = `#access_token=${TOKEN}&token_type=Bearer&expires_in=3599&scope=openid&state=abc`;
  assert.deepEqual(lerRetorno(semAgenda, { agora: AGORA }), { ok: false, motivo: 'sem_permissao', state: 'abc' });
  const semScope = `#access_token=${TOKEN}&token_type=Bearer&expires_in=3599&state=abc`;
  assert.equal(lerRetorno(semScope, { agora: AGORA }).motivo, 'sem_permissao');
  const com = (campo, valor) => bom().replace(new RegExp(`${campo}=[^&]*`), `${campo}=${encodeURIComponent(valor)}`);
  assert.equal(lerRetorno(com('access_token', '<script>alert(1)</script>'), { agora: AGORA }).motivo, 'invalido');
  assert.equal(lerRetorno(com('access_token', 'curto'), { agora: AGORA }).motivo, 'invalido');
  assert.equal(lerRetorno(com('token_type', 'Basic'), { agora: AGORA }).motivo, 'invalido');
  for (const seg of ['0', '-5', 'abc', '1.5', '99999999', '']) assert.equal(lerRetorno(com('expires_in', seg), { agora: AGORA }).motivo, 'invalido', `expires_in=${seg}`);
});

test('tokenValido: precisa existir, ter texto e faltar mais de 1 minuto para vencer', () => {
  assert.equal(tokenValido({ token: TOKEN, expiraEm: AGORA + 3_600_000 }, AGORA), true);
  assert.equal(tokenValido({ token: TOKEN, expiraEm: AGORA + 61_000 }, AGORA), true);
  assert.equal(tokenValido({ token: TOKEN, expiraEm: AGORA + 30_000 }, AGORA), false);
  assert.equal(tokenValido({ token: TOKEN, expiraEm: AGORA - 1 }, AGORA), false);
  assert.equal(tokenValido(null, AGORA), false);
  assert.equal(tokenValido({ token: '', expiraEm: AGORA + 3_600_000 }, AGORA), false);
  assert.equal(tokenValido({ token: TOKEN, expiraEm: 'amanhã' }, AGORA), false);
});

// ---------- evento na API do Google Agenda ----------

test('idDoEvento: radar + 40 hexadecimais (aceito pelo Google: a-v e 0-9), estável e diferente se muda slug ou data', async () => {
  const ev = { ...BASE, data_inicio: '2026-12-05' };
  const id = await idDoEvento(ev);
  assert.match(id, /^radar[0-9a-f]{40}$/);
  assert.match(id, /^[a-v0-9]{5,1024}$/);
  assert.equal(id, await idDoEvento({ ...ev, nome: 'Outro nome', cidade: 'Olinda' }), 'nome e cidade não entram no id');
  assert.notEqual(id, await idDoEvento({ ...ev, slug: 'outro-slug' }));
  assert.notEqual(id, await idDoEvento({ ...ev, data_inicio: '2026-12-06' }));
  assert.notEqual(id, await idDoEvento({ ...ev, data_fim: '2026-12-07' }));
});

test('lembretes: 3 dias e 1 dia antes; em dia inteiro, às 9h (minutos contados da meia-noite do primeiro dia)', () => {
  const diaInteiro = planoDoEvento({ ...BASE, data_inicio: '2026-12-05' });
  assert.deepEqual(lembretes(diaInteiro), [{ method: 'popup', minutes: 3780 }, { method: 'popup', minutes: 900 }]);
  const comHora = planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:00' });
  assert.deepEqual(lembretes(comHora), [{ method: 'popup', minutes: 4320 }, { method: 'popup', minutes: 1440 }]);
  assert.deepEqual(AVISOS_DIAS, [3, 1]);
  for (const l of [...lembretes(diaInteiro), ...lembretes(comHora)]) assert.ok(l.minutes >= 0 && l.minutes <= 40320, `${l.minutes} fora do limite do Google`);
});

test('textoDosAvisos: diz quando os avisos tocam, com a hora certa para dia inteiro e para horário', () => {
  assert.equal(textoDosAvisos(planoDoEvento({ ...BASE, data_inicio: '2026-12-05' })), 'Avisos 3 dias e 1 dia antes, às 9h.');
  assert.equal(textoDosAvisos(planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:00' })), 'Avisos 3 dias e 1 dia antes, na hora do evento.');
});

test('corpoDoEvento: dia inteiro, não confirmado, com local, amarelo e os dois avisos', async () => {
  const ev = { ...BASE, data_confirmada: false, data_inicio: '2026-11-20', data_fim: '2026-11-22', cidade: 'Aracaju', uf: 'SE' };
  const id = await idDoEvento(ev);
  assert.deepEqual(corpoDoEvento(ev, id), {
    id,
    status: 'confirmed',
    summary: 'Encontro de Teste (data a confirmar)',
    description: planoDoEvento(ev).descricao,
    colorId: '5',
    location: 'Aracaju - SE',
    start: { date: '2026-11-20' },
    end: { date: '2026-11-23' },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 3780 }, { method: 'popup', minutes: 900 }] },
  });
});

test('corpoDoEvento: um dia com horário leva dateTime com fuso e avisos no mesmo horário', async () => {
  const ev = { ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30:00', fuso: 'America/Recife' };
  const c = corpoDoEvento(ev, await idDoEvento(ev));
  assert.deepEqual(c.start, { dateTime: '2026-12-05T18:00:00', timeZone: 'America/Recife' });
  assert.deepEqual(c.end, { dateTime: '2026-12-05T22:30:00', timeZone: 'America/Recife' });
  assert.deepEqual(c.reminders.overrides, [{ method: 'popup', minutes: 4320 }, { method: 'popup', minutes: 1440 }]);
});

test('corpoDoEvento: sem data válida é null, sem local não manda location, e HTML no nome vai como texto', async () => {
  assert.equal(corpoDoEvento({ ...BASE }, 'radar0'), null);
  assert.equal(corpoDoEvento({ ...BASE, data_inicio: '2026-02-30' }, 'radar0'), null);
  const semLocal = corpoDoEvento({ ...BASE, cidade: '', data_inicio: '2026-12-05' }, 'radar0');
  assert.equal('location' in semLocal, false);
  const nome = '<img src=x onerror=alert(1)> Encontro 🏁 & cia';
  assert.equal(corpoDoEvento({ ...BASE, nome, data_inicio: '2026-12-05' }, 'radar0').summary, nome);
});

test('corpoDoEvento: os 8 dados iniciais geram corpo coerente (datas em ordem, id válido, descrição curta)', async () => {
  const comData = seed.filter((i) => i.data_inicio);
  assert.equal(comData.length, 8);
  for (const item of comData) {
    const id = await idDoEvento(item);
    const c = corpoDoEvento(item, id);
    assert.match(c.id, /^[a-v0-9]{5,1024}$/, item.slug);
    assert.ok(c.summary.length >= 3 && c.summary.length <= 200, item.slug);
    assert.ok(Array.from(c.description).length <= 900, item.slug);
    if (c.start.date) assert.ok(c.start.date < c.end.date, `${item.slug}: início antes do fim`);
    else assert.ok(c.start.dateTime < c.end.dateTime, item.slug);
    assert.equal(c.reminders.useDefault, false);
    assert.equal(c.reminders.overrides.length, 2);
  }
});

// ---------- erros ----------

test('erroDaResposta: cada resposta do Google vira um tipo de erro que o app sabe explicar', () => {
  const corpo = (reason, extra = {}) => ({ error: { errors: [{ reason }], ...extra } });
  assert.equal(erroDaResposta(401, corpo('authError')).tipo, 'auth');
  assert.equal(erroDaResposta(403, corpo('accessNotConfigured')).tipo, 'api_desligada');
  assert.equal(erroDaResposta(403, { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } }).tipo, 'api_desligada');
  assert.equal(erroDaResposta(403, corpo('rateLimitExceeded')).tipo, 'limite');
  assert.equal(erroDaResposta(403, corpo('userRateLimitExceeded')).tipo, 'limite');
  assert.equal(erroDaResposta(403, corpo('insufficientPermissions')).tipo, 'permissao');
  assert.equal(erroDaResposta(403, undefined).tipo, 'permissao');
  assert.equal(erroDaResposta(429, undefined).tipo, 'limite');
  assert.equal(erroDaResposta(400, corpo('invalid')).tipo, 'invalido');
  assert.equal(erroDaResposta(503, undefined).tipo, 'servidor');
  assert.equal(erroDaResposta(404, undefined).tipo, 'inesperado');
  assert.ok(erroDaResposta(401, undefined) instanceof ErroGoogle);
});

test('mensagemDoErro: todo tipo tem uma frase em português; tipo desconhecido cai na frase geral', () => {
  const tipos = ['negado', 'sem_permissao', 'estado', 'armazenamento', 'auth', 'api_desligada', 'permissao', 'limite', 'rede', 'invalido', 'servidor', 'inesperado'];
  const frases = new Set();
  for (const tipo of tipos) {
    const frase = mensagemDoErro(tipo);
    assert.ok(frase.length > 10 && !/undefined|\[object/.test(frase), tipo);
    assert.match(frase, /[.]$/, `${tipo} termina com ponto`);
    frases.add(frase);
  }
  assert.equal(frases.size, tipos.length, 'cada tipo tem a sua frase');
  assert.equal(mensagemDoErro('nada-a-ver'), mensagemDoErro('inesperado'));
  assert.equal(mensagemDoErro(new ErroGoogle('rede')), mensagemDoErro('rede'));
  assert.equal(mensagemDoErro(undefined), mensagemDoErro('inesperado'));
});
