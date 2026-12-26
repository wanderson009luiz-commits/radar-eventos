// Painel "Buscar na internet" da lista: assuntos prontos, campo livre e um link por rede.
import { TEMAS, linksDeBusca } from '../regras/busca.js?v=dev';
import { el } from './dom.js?v=dev';

export const linkExterno = (url, texto, atributos = {}) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...atributos }, texto);

export function painelBusca() {
  const links = el('p', { class: 'busca-links' });
  const campo = el('input', { id: 'campo-busca', type: 'search', value: TEMAS[0][1], autocomplete: 'off', enterkeyhint: 'search' });
  const atualizar = () => links.replaceChildren(...linksDeBusca(campo.value).map((l) => linkExterno(l.url, l.rede)));
  campo.addEventListener('input', atualizar);
  // A tecla "buscar" do teclado abre o primeiro link (Google).
  campo.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    links.querySelector('a')?.click();
  });
  atualizar();
  return el('details', { class: 'busca-ampla' },
    el('summary', {}, 'Buscar na internet'),
    el('p', { class: 'muted' }, 'Escolha um assunto ou escreva, e toque onde quer procurar.'),
    el('div', { class: 'temas' }, TEMAS.map(([nome, texto]) => el('button', { type: 'button', class: 'chip', onclick: () => { campo.value = texto; atualizar(); } }, nome))),
    el('label', { for: 'campo-busca' }, 'O que procurar'),
    campo,
    links,
  );
}
