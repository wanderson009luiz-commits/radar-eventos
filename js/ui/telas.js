// Telas do site: carregando, login e lista. Só mexe na página; as regras ficam em js/regras.
import { ordenarCatalogo } from '../regras/lista.js?v=dev';
import { achadosValidos, ehNovo, ordenarAchados, textoDaBusca } from '../regras/achados.js?v=dev';
import { cartao } from './cartao.js?v=dev';
import { cartaoAchado } from './achado.js?v=dev';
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

let sumico = null;

/** Aviso no rodapé. Texto vazio esconde; aviso comum some sozinho, erro fica. acao = { rotulo, fn }. */
export function avisar(texto, { erro = false, acao = null } = {}) {
  const faixa = $('#aviso');
  clearTimeout(sumico);
  faixa.replaceChildren();
  if (!texto) {
    faixa.hidden = true;
    return;
  }
  faixa.className = erro ? 'aviso erro' : 'aviso';
  faixa.append(el('span', {}, texto));
  if (acao) faixa.append(el('button', { type: 'button', class: 'btn-sec', onclick: acao.fn }, acao.rotulo));
  faixa.hidden = false;
  if (!erro) sumico = setTimeout(() => { faixa.hidden = true; }, 8000);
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

const ABAS = [['agenda', 'Agenda'], ['achados', 'Achados'], ['espera', 'Em espera']];

/** Mostra uma das listas. Devolve o nome da aba que ficou aberta. */
export function mostrarAba(nome) {
  const aba = ABAS.some(([id]) => id === nome) ? nome : 'agenda';
  for (const botao of document.querySelectorAll('.abas [role="tab"]')) {
    const ativa = botao.dataset.aba === aba;
    botao.setAttribute('aria-selected', String(ativa));
    botao.tabIndex = ativa ? 0 : -1;
  }
  for (const painel of document.querySelectorAll('[role="tabpanel"]')) painel.hidden = painel.dataset.aba !== aba;
  return aba;
}

/** Setas trocam de aba, como se espera de uma barra de abas. */
function teclaNaAba(evento, escolher) {
  const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
  if (!passo) return;
  evento.preventDefault();
  const i = ABAS.findIndex(([id]) => id === evento.currentTarget.dataset.aba);
  const proxima = ABAS[(i + passo + ABAS.length) % ABAS.length][0];
  escolher(proxima);
  document.querySelector(`#aba-${proxima}`).focus();
}

/**
 * Desenha as três listas: Agenda (com data), Achados (o que a busca trouxe) e Em espera.
 * opcoes: { aba, vistoEm, aoAba(nome), aoOcultar(achado), hora ('HH:MM' de agora, para o selo de quem é de hoje) }.
 */
export function telaLista(dados, hoje, versao, google = null, { aba = 'agenda', vistoEm = null, aoAba = null, aoOcultar = null, hora = null } = {}) {
  const alvo = $('#lista-conteudo');
  alvo.replaceChildren();
  const { datados, espera } = ordenarCatalogo(dados.catalogo, hoje);
  const achados = ordenarAchados(achadosValidos(dados.achados, hoje), vistoEm);
  const novos = achados.filter((a) => ehNovo(a, vistoEm)).length;
  const quantos = { agenda: datados.length, achados: achados.length, espera: espera.length };
  const escolher = (id) => {
    mostrarAba(id);
    aoAba?.(id);
  };

  alvo.append(el('p', { class: 'busca-status' }, textoDaBusca(dados.busca)));
  alvo.append(el('div', { class: 'abas', role: 'tablist', 'aria-label': 'Listas' }, ABAS.map(([id, rotulo]) => el('button', {
    type: 'button', role: 'tab', id: `aba-${id}`, 'data-aba': id, 'aria-controls': `painel-${id}`,
    onclick: () => escolher(id), onkeydown: (e) => teclaNaAba(e, escolher),
  }, rotulo, ' ', el('span', { class: id === 'achados' && novos ? 'conta nova' : 'conta' }, String(quantos[id]))))));

  const vazio = (texto) => el('div', { class: 'vazio' }, texto);
  const lista = (itens, desenhar) => el('ul', { class: 'lista' }, itens.map(desenhar));
  const painel = (id, ...filhos) => el('section', { role: 'tabpanel', id: `painel-${id}`, 'data-aba': id, 'aria-labelledby': `aba-${id}` }, ...filhos);
  alvo.append(
    painel('agenda', datados.length ? lista(datados, (ev) => cartao(ev, hoje, google, hora)) : vazio('Nenhum evento com data por enquanto.')),
    painel('achados',
      el('p', { class: 'explica' }, 'Trazidos de sites e notícias. Confira a data na fonte antes de ir.'),
      achados.length ? lista(achados, (a) => cartaoAchado(a, hoje, { vistoEm, google, aoOcultar })) : vazio('Nada novo para conferir. A busca roda sozinha todo dia às 6h, e o que vem das agendas de clubes entra direto na aba Agenda.')),
    painel('espera', espera.length ? lista(espera, (ev) => cartao(ev, hoje, google)) : vazio('Nada em espera.')),
  );
  mostrarAba(aba);
  $('#rodape').textContent = `Radar de Eventos · versão ${versao}`;
}
