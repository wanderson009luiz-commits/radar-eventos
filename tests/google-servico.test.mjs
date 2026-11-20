import test from 'node:test';
import assert from 'node:assert/strict';
import { criarGoogle, registrarRetorno } from '../js/google.js';
import { ESCOPO_AGENDA } from '../js/regras/google.js';

const AGORA = Date.parse('2026-11-20T15:00:00Z');
const TOKEN = 'ya29.a0AfH6SMBx-fake_token.123456789';
const TOKEN2 = 'ya29.a0AfH6SMBx-outro_token.987654321';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const EV = { slug: 'encontro-de-teste', nome: 'Encontro de Teste', categoria: 'encontro', uf: 'PE', cidade: 'Recife', data_confirmada: true, data_inicio: '2026-12-05' };
const EV2 = { ...EV, slug: 'outro-encontro', nome: 'Outro Encontro', data_inicio: '2026-12-12' };

const bom = (token = TOKEN, state = 'estado-fixo-1234') => `#access_token=${token}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(ESCOPO_AGENDA)}&state=${state}`;

/** Ambiente falso: armazenamento em memória, relógio manual, rede com respostas combinadas e navegação registrada. */
function ambiente({ respostas = [], armazenamentoBloqueado = false, tempoLimiteMs = 15000 } = {}) {
  const dados = new Map();
  const armazem = {
    ler: (k) => (dados.has(k) ? dados.get(k) : null),
    gravar: (k, v) => { if (!armazenamentoBloqueado) dados.set(k, String(v)); },
    apagar: (k) => { dados.delete(k); },
  };
  const fila = [...respostas];
  const chamadas = [];
  const navegou = [];
  let agora = AGORA;
  const buscar = async (url, init) => {
    chamadas.push({ url, metodo: init.method, auth: init.headers.Authorization, corpo: init.body ? JSON.parse(init.body) : null });
    const r = fila.shift();
    if (r === undefined) throw new Error('sem resposta combinada para este pedido');
    if (r === 'travar') return new Promise((_, rejeitar) => init.signal.addEventListener('abort', () => rejeitar(new DOMException('abortado', 'AbortError'))));
    if (r instanceof Error) throw r;
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => { if (r.corpo === undefined) throw new SyntaxError('sem corpo'); return r.corpo; } };
  };
  const google = criarGoogle({
    clientId: 'cliente.apps.googleusercontent.com',
    redirectUri: 'https://x.github.io/radar-eventos/google-retorno.html',
    buscar,
    armazem,
    agora: () => agora,
    irPara: (url) => navegou.push(url),
    aleatorio: () => 'estado-fixo-1234',
    tempoLimiteMs,
  });
  return { google, armazem, dados, chamadas, navegou, agora: () => agora, avancar: (ms) => { agora += ms; } };
}

/** Faz o que a página google-retorno.html e o início do app fazem quando o Google volta. */
function voltarDoGoogle(amb, hash = bom()) {
  const gravou = registrarRetorno({ hash, armazem: amb.armazem, agora: amb.agora() });
  return { gravou, retomada: amb.google.consumirRetorno() };
}

/** Deixa o ambiente com um token bom: passa pelo ciclo de autorização completo. */
async function comToken(opcoes) {
  const amb = ambiente(opcoes);
  await amb.google.salvar(EV);
  assert.deepEqual(voltarDoGoogle(amb).retomada, { slug: EV.slug });
  amb.navegou.length = 0;
  return amb;
}

const ok = (corpo = {}) => ({ status: 200, corpo: { htmlLink: 'https://www.google.com/calendar/event?eid=abc', ...corpo } });
const erro = (status, reason, extra = {}) => ({ status, corpo: { error: { code: status, errors: [{ reason }], ...extra } } });

test('configurado só quando há ID do cliente', () => {
  const base = { redirectUri: 'https://x/y', armazem: ambiente().armazem };
  assert.equal(criarGoogle({ ...base, clientId: '' }).configurado, false);
  assert.equal(criarGoogle({ ...base, clientId: undefined }).configurado, false);
  assert.equal(criarGoogle({ ...base, clientId: 'a.apps.googleusercontent.com' }).configurado, true);
});

test('sem token, salvar leva ao Google com o state guardado e o evento pendente, sem chamar a API', async () => {
  const amb = ambiente();
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' });
  assert.equal(amb.chamadas.length, 0);
  assert.equal(amb.navegou.length, 1);
  const u = new URL(amb.navegou[0]);
  assert.equal(`${u.origin}${u.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('state'), 'estado-fixo-1234');
  assert.equal(u.searchParams.get('client_id'), 'cliente.apps.googleusercontent.com');
  assert.equal(JSON.parse(amb.dados.get('google:pendente')).slug, EV.slug);
  assert.equal(JSON.parse(amb.dados.get('google:state')).state, 'estado-fixo-1234');
});

test('volta do Google com tudo certo: o app retoma o evento, guarda o token só na memória e salva com os avisos', async () => {
  const amb = ambiente({ respostas: [ok()] });
  await amb.google.salvar(EV);
  const { gravou, retomada } = voltarDoGoogle(amb);
  assert.equal(gravou, true);
  assert.deepEqual(retomada, { slug: EV.slug });
  assert.equal(amb.dados.size, 0, 'nada do fluxo fica no armazenamento depois de consumido, nem o token');
  const r = await amb.google.salvar(EV);
  assert.deepEqual(r, { estado: 'salvo', link: 'https://www.google.com/calendar/event?eid=abc' });
  assert.equal(amb.chamadas.length, 1);
  const [c] = amb.chamadas;
  assert.equal(c.metodo, 'POST');
  assert.equal(c.url, API);
  assert.equal(c.auth, `Bearer ${TOKEN}`);
  assert.match(c.corpo.id, /^radar[0-9a-f]{40}$/);
  assert.equal(c.corpo.summary, 'Encontro de Teste');
  assert.deepEqual(c.corpo.start, { date: '2026-12-05' });
  assert.deepEqual(c.corpo.reminders, { useDefault: false, overrides: [{ method: 'popup', minutes: 3780 }, { method: 'popup', minutes: 900 }] });
  assert.equal(amb.navegou.length, 1, 'só foi ao Google uma vez');
});

test('com token bom, outro evento salva direto, sem ir ao Google de novo', async () => {
  const amb = await comToken({ respostas: [ok(), ok()] });
  await amb.google.salvar(EV);
  await amb.google.salvar(EV2);
  assert.equal(amb.chamadas.length, 2);
  assert.notEqual(amb.chamadas[0].corpo.id, amb.chamadas[1].corpo.id);
  assert.equal(amb.navegou.length, 0);
});

test('token vencido (passou 1 hora) volta a pedir o Google', async () => {
  const amb = await comToken({ respostas: [ok()] });
  amb.avancar(3_599_000 - 30_000);
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' });
  assert.equal(amb.chamadas.length, 0);
});

test('limparToken (ao sair do app) esquece o acesso', async () => {
  const amb = await comToken();
  amb.google.limparToken();
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' });
});

test('409 e o evento existe: avisa que já estava na agenda, sem mexer nele', async () => {
  const amb = await comToken({ respostas: [erro(409, 'duplicate'), ok({ status: 'confirmed' })] });
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'ja_existia', link: 'https://www.google.com/calendar/event?eid=abc' });
  assert.deepEqual(amb.chamadas.map((c) => c.metodo), ['POST', 'GET']);
  assert.equal(amb.chamadas[1].url, `${API}/${amb.chamadas[0].corpo.id}`);
});

test('409 e o evento foi apagado (cancelled): reativa com o mesmo corpo', async () => {
  const amb = await comToken({ respostas: [erro(409, 'duplicate'), ok({ status: 'cancelled' }), ok({ status: 'confirmed' })] });
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'salvo', link: 'https://www.google.com/calendar/event?eid=abc' });
  assert.deepEqual(amb.chamadas.map((c) => c.metodo), ['POST', 'GET', 'PUT']);
  assert.equal(amb.chamadas[2].url, `${API}/${amb.chamadas[0].corpo.id}`);
  assert.deepEqual(amb.chamadas[2].corpo, amb.chamadas[0].corpo);
  assert.equal(amb.chamadas[2].corpo.status, 'confirmed');
});

test('409 e não dá para ler ou reativar o evento: vira erro explicado, não "salvo"', async () => {
  const lendo = await comToken({ respostas: [erro(409, 'duplicate'), erro(500, 'backendError')] });
  await assert.rejects(() => lendo.google.salvar(EV), (e) => e.name === 'ErroGoogle' && e.tipo === 'servidor');
  const reativando = await comToken({ respostas: [erro(409, 'duplicate'), ok({ status: 'cancelled' }), erro(403, 'insufficientPermissions')] });
  await assert.rejects(() => reativando.google.salvar(EV), (e) => e.tipo === 'permissao');
});

test('401: esquece o token e vai ao Google uma vez; se o segundo acesso também for recusado, para com erro (sem laço)', async () => {
  const amb = await comToken({ respostas: [erro(401, 'authError'), erro(401, 'authError')] });
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' });
  assert.equal(amb.navegou.length, 1, 'foi ao Google para renovar o acesso');
  assert.deepEqual(voltarDoGoogle(amb, bom(TOKEN2)).retomada, { slug: EV.slug });
  await assert.rejects(() => amb.google.salvar(EV), (e) => e.tipo === 'auth');
  assert.equal(amb.chamadas.at(-1).auth, `Bearer ${TOKEN2}`);
  assert.equal(amb.navegou.length, 1, 'não foi ao Google uma segunda vez em seguida');
  assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' }, 'um toque novo da pessoa recomeça o ciclo');
});

test('401 e depois sucesso: o aviso de "já renovei" é limpo e um 401 futuro renova de novo', async () => {
  const amb = await comToken({ respostas: [erro(401, 'authError'), ok(), erro(401, 'authError')] });
  await amb.google.salvar(EV);
  voltarDoGoogle(amb, bom(TOKEN2));
  assert.equal((await amb.google.salvar(EV)).estado, 'salvo');
  assert.deepEqual(await amb.google.salvar(EV2), { estado: 'autorizando' }, 'o 401 seguinte também renova');
});

test('erros da API viram tipos explicados e não levam ao Google', async () => {
  const casos = [
    [erro(403, 'accessNotConfigured'), 'api_desligada'],
    [erro(403, 'insufficientPermissions'), 'permissao'],
    [erro(403, 'rateLimitExceeded'), 'limite'],
    [erro(429, 'x'), 'limite'],
    [erro(400, 'invalid'), 'invalido'],
    [{ status: 503 }, 'servidor'],
    [{ status: 404 }, 'inesperado'],
  ];
  for (const [resposta, tipo] of casos) {
    const amb = await comToken({ respostas: [resposta] });
    await assert.rejects(() => amb.google.salvar(EV), (e) => e.name === 'ErroGoogle' && e.tipo === tipo, tipo);
    assert.equal(amb.navegou.length, 0, tipo);
  }
});

test('sem rede ou resposta que não termina: erro de rede', async () => {
  const semRede = await comToken({ respostas: [new TypeError('Failed to fetch')] });
  await assert.rejects(() => semRede.google.salvar(EV), (e) => e.tipo === 'rede');
  const travada = await comToken({ respostas: ['travar'], tempoLimiteMs: 20 });
  await assert.rejects(() => travada.google.salvar(EV), (e) => e.tipo === 'rede');
});

test('evento sem data válida: erro "invalido" sem chamar a API', async () => {
  const amb = await comToken();
  await assert.rejects(() => amb.google.salvar({ ...EV, data_inicio: null }), (e) => e.tipo === 'invalido');
  assert.equal(amb.chamadas.length, 0);
});

test('armazenamento bloqueado: não vai ao Google (o retorno se perderia) e explica', async () => {
  const amb = ambiente({ armazenamentoBloqueado: true });
  await assert.rejects(() => amb.google.salvar(EV), (e) => e.tipo === 'armazenamento');
  assert.equal(amb.navegou.length, 0);
});

test('retorno recusado, sem permissão ou com state diferente vira erro para o cartão certo, e o token não é guardado', async () => {
  const casos = [
    ['#error=access_denied&state=estado-fixo-1234', 'negado'],
    [`#access_token=${TOKEN}&token_type=Bearer&expires_in=3599&scope=openid&state=estado-fixo-1234`, 'sem_permissao'],
    [bom(TOKEN, 'outro-estado'), 'estado'],
    ['#algo=estranho', 'estado'],
  ];
  for (const [hash, tipo] of casos) {
    const amb = ambiente();
    await amb.google.salvar(EV);
    const { retomada } = voltarDoGoogle(amb, hash);
    assert.deepEqual(retomada, { erro: tipo, slug: EV.slug }, hash);
    assert.deepEqual(await amb.google.salvar(EV), { estado: 'autorizando' }, 'sem token, pede o Google de novo');
  }
});

test('retorno com state diferente não deixa o token no armazenamento', async () => {
  const amb = ambiente();
  await amb.google.salvar(EV);
  registrarRetorno({ hash: bom(TOKEN, 'forjado'), armazem: amb.armazem, agora: amb.agora() });
  assert.ok(!JSON.stringify([...amb.dados.values()]).includes(TOKEN));
});

test('registrarRetorno devolve false se o armazenamento não guardou', async () => {
  const amb = ambiente();
  await amb.google.salvar(EV);
  const bloqueado = { ler: amb.armazem.ler, gravar: () => {}, apagar: () => {} };
  assert.equal(registrarRetorno({ hash: bom(), armazem: bloqueado, agora: amb.agora() }), false);
});

test('pendência vencida (mais de 10 minutos), sem retorno ou com lixo no armazenamento: nada é retomado e tudo é limpo', async () => {
  const velho = ambiente();
  await velho.google.salvar(EV);
  registrarRetorno({ hash: bom(), armazem: velho.armazem, agora: velho.agora() });
  velho.avancar(11 * 60_000);
  assert.equal(velho.google.consumirRetorno(), null);
  assert.equal(velho.dados.size, 0);

  const semRetorno = ambiente();
  await semRetorno.google.salvar(EV);
  assert.equal(semRetorno.google.consumirRetorno(), null, 'a pessoa voltou sem passar pelo Google');
  assert.equal(semRetorno.dados.size, 0);

  const lixo = ambiente();
  for (const chave of ['google:pendente', 'google:retorno', 'google:state']) lixo.armazem.gravar(chave, '{isto não é json');
  assert.equal(lixo.google.consumirRetorno(), null);
  assert.equal(lixo.dados.size, 0);
  assert.equal(ambiente().google.consumirRetorno(), null, 'sem nada guardado, nada a fazer');
});
