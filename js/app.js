// Radar de Eventos: início do site. Login por e-mail e senha, depois a lista vinda da função "eventos".
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, GOOGLE_CLIENT_ID } from './config.js?v=dev';
import { appUrl, criarAuth, ErroAuth, linkDoEmail, validarCadastro, validarNovaSenha } from './auth.js?v=dev';
import { buscarDados, dadosValidos, ErroApi, ocultarAchado } from './api.js?v=dev';
import { guardar } from './armazem.js?v=dev';
import { criarGoogle } from './google.js?v=dev';
import { hojeSP, horaSP } from './regras/datas.js?v=dev';
import { mensagemDoErro } from './regras/google.js?v=dev';
import { avisar, definirSub, mensagemCarregando, mensagemLogin, mensagemSenha, mostrarAba, mostrarTela, telaLista } from './ui/telas.js?v=dev';

const VERSAO = 'dev';
const CHAVE_CACHE = 'eventos:cache';
const CHAVE_ABA = 'eventos:aba';
const CHAVE_VISTO = 'eventos:visto';
const AVISO_LINK_VENCIDO = 'Esse link do e-mail venceu ou já foi usado. Peça outro em "Esqueci a senha".';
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
let iniciando = true; // true até saber se há sessão: um link vencido pode encerrá-la nesse meio tempo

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
  const painel = acoes.closest('[role="tabpanel"]');
  if (painel?.hidden) abrirAba(mostrarAba(painel.dataset.aba));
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

let dadosNaTela = null;
let abaAtual = guardar.ler(CHAVE_ABA) || 'agenda';
const vistoAntes = guardar.ler(CHAVE_VISTO); // lido uma vez: o selo "Novo" não some enquanto a pessoa está olhando

function abrirAba(nome) {
  abaAtual = nome;
  guardar.gravar(CHAVE_ABA, nome);
  if (nome === 'achados') guardar.gravar(CHAVE_VISTO, new Date().toISOString());
}

/** Só a lista (sem mexer na tela atual), para redesenhar depois de ocultar ou desfazer. */
function desenharLista() {
  telaLista(dadosNaTela, hojeSP(), VERSAO, google, { aba: abaAtual, vistoEm: vistoAntes, aoAba: abrirAba, aoOcultar: ocultar, hora: horaSP() });
}

function desenhar(dados, { deCache = false } = {}) {
  dadosNaTela = dados;
  desenharLista();
  // Só conta como visto o que veio do servidor: nos dados salvos os achados novos podem nem estar.
  if (!deCache && abaAtual === 'achados') abrirAba('achados');
  definirSub(deCache ? 'dados salvos neste aparelho' : 'eventos, encontros e palestras de carro');
  mostrarTela('lista');
  retomarGoogle();
}

/** Tira um achado da lista deste usuário, com "Desfazer". Sem servidor, volta a aparecer e avisa. */
async function ocultar(achado, { desfazer = false } = {}) {
  const sessao = await auth.sessao();
  if (!sessao || !dadosNaTela) return;
  // Mexe só neste achado: outra ocultação em andamento não é desfeita junto. A ordem quem dá é a tela.
  const aplicar = (escondido) => {
    const outros = (dadosNaTela.achados ?? []).filter((a) => a.id !== achado.id);
    dadosNaTela = { ...dadosNaTela, achados: escondido ? outros : [achado, ...outros] };
    const rolagem = window.scrollY;
    desenharLista();
    window.scrollTo(0, rolagem);
  };
  const gravarCache = () => {
    const c = lerCache(sessao.user?.id);
    if (c) guardar.gravar(CHAVE_CACHE, JSON.stringify({ ...c, dados: { ...c.dados, achados: dadosNaTela.achados } }));
  };
  aplicar(!desfazer);
  avisar('');
  try {
    await ocultarAchado(sessao.access_token, achado.id, { desfazer });
  } catch (e) {
    aplicar(desfazer);
    gravarCache();
    if (e instanceof ErroApi && e.tipo === 'sessao') return pedirLogin('Sua sessão venceu. Entre de novo.');
    avisar(desfazer ? 'Não consegui desfazer agora.' : 'Não consegui ocultar agora.', { erro: true });
    return;
  }
  gravarCache();
  if (!desfazer) avisar('Ocultado.', { acao: { rotulo: 'Desfazer', fn: () => ocultar(achado, { desfazer: true }) } });
}

async function carregar(sessao, { aviso = '' } = {}) {
  mostrarTela('carregando');
  mensagemCarregando('Buscando os eventos…');
  try {
    const dados = await buscarDados(sessao.access_token);
    guardar.gravar(CHAVE_CACHE, JSON.stringify({ salvo_em: new Date().toISOString(), usuario_id: dados.usuario.id, dados }));
    avisar(aviso);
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

/** A pessoa chegou pelo link de "Esqueci a senha": pede a senha nova antes de mostrar a lista. */
function pedirSenha(sessao) {
  definirSub('troque a sua senha');
  avisar('');
  mensagemSenha();
  $('#campo-usuario-senha').value = sessao.user?.email ?? ''; // o navegador guarda a senha na conta certa
  mostrarTela('senha');
}

/** Sai da tela de senha nova para a lista, apagando o que foi digitado. */
async function irParaLista(opcoes) {
  $('#form-senha').reset();
  const sessao = await auth.sessao();
  if (sessao) await carregar(sessao, opcoes);
  else pedirLogin('Sua sessão terminou. Entre de novo.');
}

async function enviarSenha(evento) {
  evento.preventDefault();
  const senha = $('#campo-nova-senha').value;
  const erro = validarNovaSenha(senha, $('#campo-repetir-senha').value);
  mensagemSenha(erro);
  if (erro) return;
  const botao = $('#btn-salvar-senha');
  botao.disabled = true;
  try {
    await auth.novaSenha(senha);
    await irParaLista({ aviso: 'Senha trocada.' });
  } catch (e) {
    mensagemSenha(e instanceof ErroAuth ? e.message : 'Não deu certo. Tente de novo.');
  } finally {
    botao.disabled = false;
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
  const link = linkDoEmail(location.hash); // antes do cliente do Supabase, que limpa o endereço
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  auth = criarAuth(sb);
  if (google.configurado) retomada = google.consumirRetorno(); // se a pessoa acabou de voltar do Google
  $('#form-login').addEventListener('submit', enviarLogin);
  $('#btn-trocar-modo').addEventListener('click', () => definirModo(modo === 'entrar' ? 'criar' : 'entrar'));
  $('#btn-esqueci').addEventListener('click', esqueciSenha);
  $('#btn-sair').addEventListener('click', sair);
  $('#form-senha').addEventListener('submit', enviarSenha);
  $('#btn-agora-nao').addEventListener('click', () => irParaLista());
  auth.aoMudar((evento) => {
    // Sem chamar o Supabase aqui dentro. Fim de sessão por outro motivo (outra aba, token inválido) volta ao login.
    if (evento === 'SIGNED_OUT' && !saindo && !iniciando) setTimeout(() => pedirLogin('Sua sessão terminou. Entre de novo.'), 0);
  });
  const sessao = await auth.sessao();
  iniciando = false;
  if (link === 'erro') history.replaceState(null, '', appUrl()); // o erro do link não volta ao recarregar
  if (sessao && link === 'recuperacao') return pedirSenha(sessao);
  if (!sessao) return pedirLogin(link ? AVISO_LINK_VENCIDO : '');
  await carregar(sessao);
  if (link === 'erro') avisar(AVISO_LINK_VENCIDO, { erro: true });
}

iniciar();
