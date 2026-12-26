// Telas do site: carregando, login e lista. Só mexe na página; as regras ficam em js/regras.
import { ordenarCatalogo } from '../regras/lista.js?v=dev';
import { cartao } from './cartao.js?v=dev';
import { painelBusca } from './busca.js?v=dev';
import { el } from './dom.js?v=dev';

const $ = (seletor) => document.querySelector(seletor);

export function mostrarTela(qual) {
  for (const id of ['carregando', 'login', 'senha', 'lista']) $(`#tela-${id}`).hidden = id !== qual;
  $('#btn-sair').hidden = qual !== 'lista';
}

export function definirSub(texto) {
  $('#sub').textContent = texto;
}

export function mensagemCarregando(texto) {
  $('#msg-carregando').textContent = texto;
}

/** Faixa de aviso no topo. texto vazio esconde. acao = { rotulo, fn }. */
export function avisar(texto, { erro = false, acao = null } = {}) {
  const faixa = $('#aviso');
  faixa.replaceChildren();
  if (!texto) {
    faixa.hidden = true;
    return;
  }
  faixa.className = erro ? 'aviso erro' : 'aviso';
  faixa.append(el('span', {}, texto));
  if (acao) faixa.append(el('button', { type: 'button', class: 'btn-sec', onclick: acao.fn }, acao.rotulo));
  faixa.hidden = false;
}

/** Mensagens de erro e de aviso do formulário de login. */
export function mensagemLogin({ erro = '', info = '' } = {}) {
  const e = $('#erro-login');
  e.textContent = erro;
  e.hidden = !erro;
  const i = $('#info-login');
  i.textContent = info;
  i.hidden = !info;
}

/** Mensagem de erro da tela de senha nova. */
export function mensagemSenha(erro = '') {
  const e = $('#erro-senha');
  e.textContent = erro;
  e.hidden = !erro;
}

/** Desenha a lista inicial: itens com data (acontecendo primeiro) e a lista de espera. */
export function telaLista(dados, hoje, versao, google = null) {
  const alvo = $('#lista-conteudo');
  alvo.replaceChildren();
  const { datados, espera } = ordenarCatalogo(dados.catalogo, hoje);
  alvo.append(painelBusca());
  if (!datados.length && !espera.length) {
    alvo.append(el('div', { class: 'vazio' }, 'Nada cadastrado ainda.'));
  } else {
    if (datados.length) alvo.append(el('ul', { class: 'lista' }, datados.map((ev) => cartao(ev, hoje, google))));
    else alvo.append(el('div', { class: 'vazio' }, 'Nenhum evento com data por enquanto.'));
    if (espera.length) {
      alvo.append(el('h2', { class: 'secao-titulo' }, 'Em espera'), el('ul', { class: 'lista' }, espera.map((ev) => cartao(ev, hoje, google))));
    }
  }
  $('#rodape').textContent = `Radar de Eventos · versão ${versao}`;
}
