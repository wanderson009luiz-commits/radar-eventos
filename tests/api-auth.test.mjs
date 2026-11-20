import test from 'node:test';
import assert from 'node:assert/strict';
import { traduzirErroAuth, validarCadastro, appUrl, criarAuth, ErroAuth } from '../js/auth.js';
import { buscarDados, dadosValidos, ErroApi } from '../js/api.js';

test('traduzirErroAuth cobre as 6 mensagens', () => {
  assert.equal(traduzirErroAuth('Invalid login credentials'), 'E-mail ou senha incorretos.');
  assert.equal(traduzirErroAuth('Email not confirmed'), 'Confirme seu e-mail pelo link que enviamos.');
  assert.equal(traduzirErroAuth('User already registered'), 'Esse e-mail já tem conta. Use Entrar.');
  assert.equal(traduzirErroAuth('For security purposes, you can only request this after 45 seconds.'), 'Muitas tentativas. Espere um pouco e tente de novo.');
  assert.equal(traduzirErroAuth('email rate limit exceeded'), 'Muitas tentativas. Espere um pouco e tente de novo.');
  assert.equal(traduzirErroAuth('Failed to fetch'), 'Sem conexão. Confira a internet.');
  assert.equal(traduzirErroAuth('algo que ninguém previu'), 'Não deu certo. Tente de novo.');
  assert.equal(traduzirErroAuth(undefined), 'Não deu certo. Tente de novo.');
});

test('validarCadastro: e-mail inválido e senha curta', () => {
  assert.equal(validarCadastro('', 'senhaboa123'), 'Digite um e-mail válido.');
  assert.equal(validarCadastro('sem-arroba', 'senhaboa123'), 'Digite um e-mail válido.');
  assert.equal(validarCadastro('a@b.com', '1234567'), 'A senha precisa ter pelo menos 8 caracteres.');
  assert.equal(validarCadastro(' a@b.com ', '12345678'), '');
});

test('appUrl não inclui o hash nem a busca', () => {
  assert.equal(appUrl({ origin: 'https://x.github.io', pathname: '/radar-eventos/', hash: '#a', search: '?b=1' }), 'https://x.github.io/radar-eventos/');
});

const DADOS_OK = {
  gerado_em: '2026-11-20T12:00:00.000Z',
  usuario: { id: 'u1', admin: false },
  catalogo: [{ slug: 'x', nome: 'Evento X', categoria: 'evento' }],
  marcas: [],
  checklist: [],
  contatos: [],
};
const resposta = (status, corpo) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status });

test('dadosValidos rejeita lista que não é lista e aceita as 4 listas vazias', () => {
  assert.equal(dadosValidos(DADOS_OK), true);
  assert.equal(dadosValidos({ ...DADOS_OK, catalogo: [] }), true);
  assert.equal(dadosValidos({ ...DADOS_OK, catalogo: 'x' }), false);
  assert.equal(dadosValidos({ ...DADOS_OK, marcas: null }), false);
  assert.equal(dadosValidos({ ...DADOS_OK, usuario: null }), false);
  assert.equal(dadosValidos({ ...DADOS_OK, catalogo: [{ slug: 'x', nome: 'N', categoria: 'curso' }] }), false);
  assert.equal(dadosValidos(null), false);
});

test('buscarDados: 401 sessao, rede, 500 servidor, JSON ruim ou formato errado, ok com catálogo vazio', async () => {
  const tipo = async (fetchFn) => {
    try {
      await buscarDados('t', { fetchFn, url: 'https://x/eventos' });
      return 'ok';
    } catch (e) {
      assert.ok(e instanceof ErroApi);
      return e.tipo;
    }
  };
  assert.equal(await tipo(async () => resposta(401, { erro: 'sessão inválida' })), 'sessao');
  assert.equal(await tipo(async () => { throw new TypeError('Failed to fetch'); }), 'rede');
  assert.equal(await tipo(async () => resposta(500, 'Erro interno.')), 'servidor');
  assert.equal(await tipo(async () => resposta(200, 'isto não é json')), 'formato');
  assert.equal(await tipo(async () => resposta(200, { ...DADOS_OK, catalogo: 'x' })), 'formato');
  assert.equal(await tipo(async () => resposta(200, { ...DADOS_OK, catalogo: [] })), 'ok');
});

test('buscarDados manda o token e pede /dados', async () => {
  let visto;
  const dados = await buscarDados('meu-token', {
    url: 'https://x/eventos',
    fetchFn: async (url, init) => {
      visto = { url, authorization: init.headers.authorization };
      return resposta(200, DADOS_OK);
    },
  });
  assert.equal(visto.url, 'https://x/eventos/dados');
  assert.equal(visto.authorization, 'Bearer meu-token');
  assert.deepEqual(dados.usuario, { id: 'u1', admin: false });
});

test('criarAuth: entrar chama signInWithPassword e traduz o erro', async () => {
  const chamadas = [];
  const sb = {
    auth: {
      signInWithPassword: async (args) => {
        chamadas.push(args);
        return args.password === 'certa' ? { data: { session: { access_token: 't' } }, error: null } : { data: null, error: { message: 'Invalid login credentials' } };
      },
    },
  };
  const auth = criarAuth(sb);
  const dados = await auth.entrar(' a@b.com ', 'certa');
  assert.equal(dados.session.access_token, 't');
  assert.deepEqual(chamadas[0], { email: 'a@b.com', password: 'certa' });
  await assert.rejects(auth.entrar('a@b.com', 'errada'), (e) => e instanceof ErroAuth && e.message === 'E-mail ou senha incorretos.');
});

test('criarAuth: criarConta e recuperar mandam o endereço de volta para o site', async () => {
  const vistos = {};
  const sb = {
    auth: {
      signUp: async (args) => { vistos.signUp = args; return { data: {}, error: null }; },
      resetPasswordForEmail: async (email, opcoes) => { vistos.reset = { email, opcoes }; return { data: {}, error: null }; },
    },
  };
  const auth = criarAuth(sb, { origin: 'https://x.github.io', pathname: '/radar-eventos/' });
  await auth.criarConta('a@b.com', '12345678');
  await auth.recuperar('a@b.com');
  assert.equal(vistos.signUp.options.emailRedirectTo, 'https://x.github.io/radar-eventos/');
  assert.deepEqual(vistos.reset, { email: 'a@b.com', opcoes: { redirectTo: 'https://x.github.io/radar-eventos/' } });
});
