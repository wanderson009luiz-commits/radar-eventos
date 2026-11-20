// Radar de Eventos: início do site. Login por e-mail e senha, depois a lista vinda da função "eventos".
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, GOOGLE_CLIENT_ID } from './config.js?v=dev';
import { criarAuth, ErroAuth, validarCadastro } from './auth.js?v=dev';
import { buscarDados, dadosValidos, ErroApi } from './api.js?v=dev';
import { guardar } from './armazem.js?v=dev';
import { criarGoogle } from './google.js?v=dev';
import { hojeSP } from './regras/datas.js?v=dev';
import { mensagemDoErro } from './regras/google.js?v=dev';
import { avisar, definirSub, mensagemCarregando, mensagemLogin, mostrarTela, telaLista } from './ui/telas.js?v=dev';

const VERSAO = 'dev';
const CHAVE_CACHE = 'eventos:cache';
const $ = (seletor) => document.querySelector(seletor);

function lerCache(usuarioId) {
  try {
    const c = JSON.parse(guardar.ler(CHAVE_CACHE) || 'null');
    return c && c.usuario_id === usuarioId && dadosValidos(c.dados) ? c : null;
  } catch {
    return null;
  }
}

let auth = null;
let modo = 'entrar'; // 'entrar' | 'criar'
let saindo = false; // true enquanto o próprio site encerra a sessão

// Google Agenda: com o ID do cliente o botão salva direto; sem ele só abre o editor do Google.
const google = criarGoogle({ clientId: GOOGLE_CLIENT_ID, redirectUri: new URL('google-retorno.html', document.baseURI).href, armazem: guardar });
let retomada = null; // quando a pessoa volta do Google: { slug } salva aquele evento, { erro, slug } mostra o erro nele

/** Depois de desenhar a lista: retoma o evento que a pessoa tocou antes de ir ao Google. Uma vez só. */
function retomarGoogle() {
  if (!retomada) return;
  const { slug, erro } = retomada;
  retomada = null;
  const acoes = document.querySelector(`[data-slug="${CSS.escape(String(slug))}"] .card-acoes`);
  if (!acoes) {
    if (erro) avisar(mensagemDoErro(erro), { erro: true });
    return;
  }
  acoes.scrollIntoView({ block: 'center' });
  acoes.dispatchEvent(new CustomEvent(erro ? 'agenda:erro' : 'agenda:salvar', { detail: erro }));
}

async function encerrarSessao() {
  google.limparToken(); // sair do app também esquece o acesso ao Google
  saindo = true;
  try {
    await auth.sair();
  } catch {
    /* sem conexão: o login aparece do mesmo jeito */
  } finally {
    saindo = false;
  }
}

function definirModo(novo) {
  modo = novo;
  const criando = modo === 'criar';
  $('#titulo-login').textContent = criando ? 'Criar conta' : 'Entrar';
  $('#texto-login').textContent = criando ? 'Use seu e-mail e uma senha de pelo menos 8 caracteres.' : 'Use o e-mail e a senha da sua conta.';
  $('#btn-entrar').textContent = criando ? 'Criar conta' : 'Entrar';
  $('#btn-trocar-modo').textContent = criando ? 'Já tenho conta' : 'Criar conta';
  $('#campo-senha').setAttribute('autocomplete', criando ? 'new-password' : 'current-password');
  mensagemLogin();
}

function pedirLogin(aviso = '') {
  definirSub('entre para ver os eventos');
  mostrarTela('login');
  avisar(aviso, { erro: Boolean(aviso) });
}

function desenhar(dados, { deCache = false } = {}) {
  telaLista(dados, hojeSP(), VERSAO, google);
  definirSub(deCache ? 'dados salvos neste aparelho' : 'eventos, encontros e palestras de carro');
  mostrarTela('lista');
  retomarGoogle();
}

async function carregar(sessao) {
  mostrarTela('carregando');
  mensagemCarregando('Buscando os eventos…');
  try {
    const dados = await buscarDados(sessao.access_token);
    guardar.gravar(CHAVE_CACHE, JSON.stringify({ salvo_em: new Date().toISOString(), usuario_id: dados.usuario.id, dados }));
    avisar('');
    desenhar(dados);
  } catch (e) {
    if (e instanceof ErroApi && e.tipo === 'sessao') {
      guardar.apagar(CHAVE_CACHE);
      await encerrarSessao();
      pedirLogin('Sua sessão venceu. Entre de novo.');
      return;
    }
    const motivo = e instanceof ErroApi && e.tipo === 'formato'
      ? 'O servidor respondeu algo inesperado.'
      : 'Sem conexão com o servidor agora.';
    const cache = lerCache(sessao.user?.id);
    const tentarDeNovo = { rotulo: 'Tentar de novo', fn: () => carregar(sessao) };
    if (cache) {
      desenhar(cache.dados, { deCache: true });
      avisar(`${motivo} Mostrando os dados salvos.`, { erro: true, acao: tentarDeNovo });
    } else {
      mostrarTela('carregando');
      mensagemCarregando(`${motivo} Confira a internet e tente de novo.`);
      avisar(motivo, { erro: true, acao: tentarDeNovo });
    }
  }
}

async function enviarLogin(evento) {
  evento.preventDefault();
  const email = $('#campo-email').value;
  const senha = $('#campo-senha').value;
  mensagemLogin();
  const erro = modo === 'criar' ? validarCadastro(email, senha) : (!email.trim() || !senha ? 'Digite o e-mail e a senha.' : '');
  if (erro) return mensagemLogin({ erro });
  const botao = $('#btn-entrar');
  botao.disabled = true;
  try {
    if (modo === 'criar') {
      const dados = await auth.criarConta(email, senha);
      if (!dados?.session) return mensagemLogin({ info: 'Conta criada. Confira seu e-mail para confirmar e depois entre.' });
      await carregar(dados.session);
    } else {
      const dados = await auth.entrar(email, senha);
      avisar('');
      await carregar(dados.session);
    }
    $('#campo-senha').value = '';
  } catch (e) {
    mensagemLogin({ erro: e instanceof ErroAuth ? e.message : 'Não deu certo. Tente de novo.' });
  } finally {
    botao.disabled = false;
  }
}

async function esqueciSenha() {
  const email = $('#campo-email').value;
  mensagemLogin();
  if (!email.trim()) return mensagemLogin({ erro: 'Digite seu e-mail primeiro.' });
  try {
    await auth.recuperar(email);
    mensagemLogin({ info: 'Se esse e-mail tem conta, enviamos um link para trocar a senha.' });
  } catch (e) {
    mensagemLogin({ erro: e instanceof ErroAuth ? e.message : 'Não deu certo. Tente de novo.' });
  }
}

async function sair() {
  guardar.apagar(CHAVE_CACHE);
  await encerrarSessao();
  pedirLogin();
}

async function iniciar() {
  if (!window.supabase?.createClient) {
    mostrarTela('carregando');
    mensagemCarregando('Não consegui carregar o login. Recarregue a página.');
    return;
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  auth = criarAuth(sb);
  if (google.configurado) retomada = google.consumirRetorno(); // se a pessoa acabou de voltar do Google
  $('#form-login').addEventListener('submit', enviarLogin);
  $('#btn-trocar-modo').addEventListener('click', () => definirModo(modo === 'entrar' ? 'criar' : 'entrar'));
  $('#btn-esqueci').addEventListener('click', esqueciSenha);
  $('#btn-sair').addEventListener('click', sair);
  auth.aoMudar((evento) => {
    // Sem chamar o Supabase aqui dentro. Fim de sessão por outro motivo (outra aba, token inválido) volta ao login.
    if (evento === 'SIGNED_OUT' && !saindo) setTimeout(() => pedirLogin('Sua sessão terminou. Entre de novo.'), 0);
  });
  const sessao = await auth.sessao();
  if (sessao) await carregar(sessao);
  else pedirLogin();
}

iniciar();
