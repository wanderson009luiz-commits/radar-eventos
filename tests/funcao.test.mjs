import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandler } from '../supabase/functions/eventos/handlers.js';
import { criarVerificador } from '../supabase/functions/eventos/autenticar.js';
import { criarRepo, repoSobDemanda } from '../supabase/functions/eventos/repo.js';

const ORIGEM = 'https://wanderson009luiz-commits.github.io';
const DADOS = { admin: false, catalogo: [{ slug: 'x' }], marcas: [], checklist: [], contatos: [] };

function montar({ repoFalha = false } = {}) {
  const chamadas = { repo: [], token: [] };
  const handler = criarHandler({
    repo: {
      async dados(id) {
        chamadas.repo.push(id);
        if (repoFalha) throw new Error('segredo do banco: senha=123');
        return DADOS;
      },
    },
    verificarToken: async (token) => {
      chamadas.token.push(token);
      return token === 'bom' ? { id: 'u1' } : null;
    },
    origensPermitidas: [ORIGEM],
    agora: () => new Date('2026-11-20T12:00:00Z'),
  });
  return { handler, chamadas };
}

const pedir = (handler, caminho, init = {}) => handler(new Request(`https://x.supabase.co/functions/v1/eventos${caminho}`, init));

test('GET /saude responde 200 sem token (com ou sem barra final)', async () => {
  const { handler } = montar();
  for (const caminho of ['/saude', '/saude/']) {
    const r = await pedir(handler, caminho);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
  }
});

test('GET /dados sem token -> 401 e o repo não é chamado', async () => {
  const { handler, chamadas } = montar();
  const r = await pedir(handler, '/dados');
  assert.equal(r.status, 401);
  assert.deepEqual(await r.json(), { erro: 'sessão inválida' });
  assert.equal(chamadas.repo.length, 0);
});

test('GET /dados com cabeçalho mal formado ou token recusado -> 401', async () => {
  const { handler, chamadas } = montar();
  assert.equal((await pedir(handler, '/dados', { headers: { authorization: 'Basic abc' } })).status, 401);
  assert.equal((await pedir(handler, '/dados', { headers: { authorization: 'Bearer ruim' } })).status, 401);
  assert.equal(chamadas.repo.length, 0);
});

test('GET /dados com token válido -> 200 com usuario, as 4 listas e o id verificado no repo', async () => {
  const { handler, chamadas } = montar();
  const r = await pedir(handler, '/dados', { headers: { authorization: 'Bearer bom' } });
  assert.equal(r.status, 200);
  const corpo = await r.json();
  assert.deepEqual(corpo.usuario, { id: 'u1', admin: false });
  assert.equal(corpo.gerado_em, '2026-11-20T12:00:00.000Z');
  for (const lista of ['catalogo', 'marcas', 'checklist', 'contatos']) assert.ok(Array.isArray(corpo[lista]), lista);
  assert.deepEqual(chamadas.repo, ['u1']);
});

test('CORS: origem permitida recebe o cabeçalho, origem desconhecida não', async () => {
  const { handler } = montar();
  const ok = await pedir(handler, '/dados', { method: 'OPTIONS', headers: { origin: ORIGEM } });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGEM);
  assert.match(ok.headers.get('access-control-allow-headers'), /authorization/);
  const ruim = await pedir(handler, '/dados', { method: 'OPTIONS', headers: { origin: 'https://malicioso.example' } });
  assert.equal(ruim.status, 204);
  assert.equal(ruim.headers.get('access-control-allow-origin'), null);
  const resposta = await pedir(handler, '/saude', { headers: { origin: ORIGEM } });
  assert.equal(resposta.headers.get('access-control-allow-origin'), ORIGEM);
});

test('POST em /dados -> 405 e rota desconhecida -> 404', async () => {
  const { handler } = montar();
  assert.equal((await pedir(handler, '/dados', { method: 'POST' })).status, 405);
  assert.equal((await pedir(handler, '/outra')).status, 404);
});

test('erro do repo -> 500 com texto genérico, sem vazar a mensagem do banco', async () => {
  const { handler } = montar({ repoFalha: true });
  const r = await pedir(handler, '/dados', { headers: { authorization: 'Bearer bom' } });
  assert.equal(r.status, 500);
  const texto = await r.text();
  assert.equal(texto, 'Erro interno.');
  assert.ok(!texto.includes('senha'));
});

test('criarVerificador: 200 devolve { id }; 401 devolve null; falha de rede e 500 lançam', async () => {
  const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status });
  const com = (fetchFn) => criarVerificador({ url: 'https://x.supabase.co', anonKey: 'chave', fetchFn });
  assert.deepEqual(await com(async () => resposta(200, { id: 'u9' }))('t'), { id: 'u9' });
  assert.equal(await com(async () => resposta(401, {}))('t'), null);
  assert.equal(await com(async () => resposta(200, { semid: true }))('t'), null);
  await assert.rejects(com(async () => { throw new TypeError('rede'); })('t'));
  await assert.rejects(com(async () => resposta(500, {}))('t'));
});

test('criarVerificador envia o token e a chave pública para o endereço certo', async () => {
  let visto;
  const verificar = criarVerificador({
    url: 'https://x.supabase.co',
    anonKey: 'chave-publica',
    fetchFn: async (url, init) => {
      visto = { url, headers: init.headers };
      return new Response(JSON.stringify({ id: 'u1' }), { status: 200 });
    },
  });
  await verificar('meu-token');
  assert.equal(visto.url, 'https://x.supabase.co/auth/v1/user');
  assert.equal(visto.headers.authorization, 'Bearer meu-token');
  assert.equal(visto.headers.apikey, 'chave-publica');
});

test('criarRepo: numa transação, define o usuário, troca para authenticated e só então lê', async () => {
  const registro = [];
  const tx = (strings, ...valores) => {
    registro.push({ sql: strings.join('?'), valores });
    return Promise.resolve(strings.join('').includes('dados_do_usuario') ? [{ d: DADOS }] : []);
  };
  const sql = { begin: async (fn) => fn(tx) };
  const dados = await criarRepo(sql).dados('u1');
  assert.deepEqual(dados, DADOS);
  assert.equal(registro.length, 3);
  assert.match(registro[0].sql, /set_config\('request\.jwt\.claims'/);
  assert.deepEqual(JSON.parse(registro[0].valores[0]), { sub: 'u1', role: 'authenticated' });
  assert.match(registro[1].sql, /set local role authenticated/);
  assert.match(registro[2].sql, /eventos\.dados_do_usuario\(\)/);
});

const ID = '20000000-0000-4000-8000-000000000001';
const postar = (handler, rota, corpo, token = 'bom') => pedir(handler, `/${rota}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', origin: ORIGEM }, body: corpo });

function montarAchados({ erro = null } = {}) {
  const feitos = [];
  const registrar = (acao) => async (usuario, id) => {
    if (erro) throw erro;
    feitos.push([acao, usuario, id]);
  };
  const handler = criarHandler({
    repo: { dados: async () => ({ ...DADOS, achados: [{ id: ID }], busca: { quando: 'agora' } }), ocultar: registrar('ocultar'), mostrar: registrar('mostrar') },
    verificarToken: async (token) => (token === 'bom' ? { id: 'u1' } : null),
    origensPermitidas: [ORIGEM],
  });
  return { handler, feitos };
}

test('GET /dados repassa os achados e o resumo da última busca (e lista vazia se o banco não mandar)', async () => {
  const { handler } = montarAchados();
  const corpo = await (await pedir(handler, '/dados', { headers: { authorization: 'Bearer bom' } })).json();
  assert.deepEqual(corpo.achados, [{ id: ID }]);
  assert.deepEqual(corpo.busca, { quando: 'agora' });
  const velho = await (await pedir(montar().handler, '/dados', { headers: { authorization: 'Bearer bom' } })).json();
  assert.deepEqual(velho.achados, []);
  assert.equal(velho.busca, null);
});

test('a ligação usada no ar (repoSobDemanda) atende as três rotas, abrindo o banco só quando pedem', async () => {
  let aberturas = 0;
  const comandos = [];
  const tx = (strings) => {
    comandos.push(strings.join('?'));
    return Promise.resolve(strings.join('').includes('dados_do_usuario') ? [{ d: DADOS }] : []);
  };
  const handler = criarHandler({
    repo: repoSobDemanda(() => { aberturas += 1; return { begin: async (fn) => fn(tx) }; }),
    verificarToken: async () => ({ id: 'u1' }),
    origensPermitidas: [ORIGEM],
  });
  assert.equal(aberturas, 0, 'não abre o banco ao subir a função');
  assert.equal((await pedir(handler, '/dados', { headers: { authorization: 'Bearer bom' } })).status, 200);
  for (const rota of ['ocultar', 'mostrar']) assert.equal((await postar(handler, rota, JSON.stringify({ id: ID }))).status, 200, rota);
  assert.ok(comandos.some((c) => /insert into eventos\.achados_ocultos/.test(c)));
  assert.ok(comandos.some((c) => /delete from eventos\.achados_ocultos/.test(c)));
});

test('POST /ocultar e /mostrar: valem só para o usuário do token', async () => {
  const { handler, feitos } = montarAchados();
  for (const rota of ['ocultar', 'mostrar']) {
    const r = await postar(handler, rota, JSON.stringify({ id: ID, user_id: 'outro' }));
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGEM);
  }
  assert.deepEqual(feitos, [['ocultar', 'u1', ID], ['mostrar', 'u1', ID]]);
});

test('POST /ocultar: sem sessão, id torto, corpo torto ou gigante e GET não mexem em nada', async () => {
  const { handler, feitos } = montarAchados();
  assert.equal((await postar(handler, 'ocultar', JSON.stringify({ id: ID }), 'ruim')).status, 401);
  for (const corpo of ['', 'x', 'null', '{}', '{"id":"1 or 1=1"}', '{"id":123}', JSON.stringify({ id: ID, lixo: 'a'.repeat(300) })]) {
    assert.equal((await postar(handler, 'ocultar', corpo)).status, 400, corpo.slice(0, 40));
  }
  assert.equal((await pedir(handler, '/ocultar', { headers: { authorization: 'Bearer bom' } })).status, 405);
  assert.equal(feitos.length, 0);
});

test('POST /ocultar de achado que não existe -> 404; outro erro do banco -> 500 sem detalhe', async () => {
  const sumiu = montarAchados({ erro: Object.assign(new Error('fk'), { code: '23503' }) });
  assert.equal((await postar(sumiu.handler, 'ocultar', JSON.stringify({ id: ID }))).status, 404);
  const quebrou = montarAchados({ erro: new Error('senha=123') });
  const r = await postar(quebrou.handler, 'ocultar', JSON.stringify({ id: ID }));
  assert.equal(r.status, 500);
  assert.equal(await r.text(), 'Erro interno.');
});

test('CORS do ocultar: o navegador pode mandar POST a partir do site', async () => {
  const r = await pedir(montarAchados().handler, '/ocultar', { method: 'OPTIONS', headers: { origin: ORIGEM } });
  assert.match(r.headers.get('access-control-allow-methods'), /POST/);
});

test('criarRepo: ocultar e mostrar rodam como o usuário, dentro da transação', async () => {
  const registro = [];
  const tx = (strings, ...valores) => {
    registro.push({ sql: strings.join('?'), valores });
    return Promise.resolve([]);
  };
  const repo = criarRepo({ begin: async (fn) => fn(tx) });
  await repo.ocultar('u1', ID);
  await repo.mostrar('u1', ID);
  assert.equal(registro.length, 6);
  assert.match(registro[1].sql, /set local role authenticated/);
  assert.match(registro[2].sql, /insert into eventos\.achados_ocultos/);
  assert.match(registro[5].sql, /delete from eventos\.achados_ocultos where user_id = \? and achado_id = \?/);
  assert.deepEqual(registro[5].valores, ['u1', ID]);
});
