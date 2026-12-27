// Cartão de um achado da busca: o que é, quando (se a fonte diz), de onde veio, abrir, salvar na agenda e ocultar.
import { dadosDoAchado } from '../regras/achados.js?v=dev';
import { acoesDeAgenda } from './agenda.js?v=dev';
import { el, linkExterno } from './dom.js?v=dev';
import { distintivo } from './icones.js?v=dev';

/** google: serviço do Google Agenda ou null. aoOcultar(achado): tira da lista deste usuário. */
export function cartaoAchado(achado, hoje, { vistoEm = null, google = null, aoOcultar = null } = {}) {
  const a = dadosDoAchado(achado, hoje, vistoEm);
  return el('li', { class: a.agendaUrl ? 'card achado com-agenda' : 'card achado', 'data-slug': a.slug },
    el('div', { class: 'card-data' }, el('span', { class: 'dia' }, a.dia), el('span', { class: 'mes' }, a.mes)),
    el('div', { class: 'card-corpo' },
      el('div', { class: 'cat' }, distintivo(a.categoria), a.categoriaRotulo, a.novo ? el('span', { class: 'novo' }, 'Novo') : null),
      el('h3', {}, a.titulo),
      el('p', { class: 'meta' }, el('strong', {}, a.quando)),
      el('p', { class: 'meta' }, a.onde),
      el('div', { class: 'acoes-achado' },
        linkExterno(a.url, 'Abrir', { class: 'btn-sec', 'aria-label': `Abrir a fonte: ${a.titulo}` }),
        el('button', { type: 'button', class: 'btn-sec', 'aria-label': `Ocultar: ${a.titulo}`, onclick: () => aoOcultar?.(achado) }, 'Ocultar')),
    ),
    a.agendaUrl ? acoesDeAgenda({ ev: a.evento, nome: a.titulo, linkEditor: a.agendaUrl, google }) : null,
  );
}
