// Cartão de um evento na lista.
import { dadosDoCartao } from '../regras/lista.js?v=dev';
import { el } from './dom.js?v=dev';
import { distintivo, iconeAgenda } from './icones.js?v=dev';

export function cartao(ev, hoje) {
  const c = dadosDoCartao(ev, hoje);
  return el('li', { class: c.agendaUrl ? 'card com-agenda' : 'card', 'data-slug': ev.slug },
    el('div', { class: 'card-data' }, el('span', { class: 'dia' }, c.dia), el('span', { class: 'mes' }, c.mes)),
    el('div', { class: 'card-corpo' },
      el('div', { class: 'cat' }, distintivo(c.categoria), c.categoriaRotulo),
      el('h3', {}, c.nome),
      el('p', { class: 'meta' }, el('strong', {}, c.datas), c.horario ? ` · ${c.horario}` : ''),
      el('p', { class: 'meta' }, c.local, c.preco ? ` · ${c.preco}` : ''),
      c.costuma ? el('p', { class: 'meta' }, c.costuma) : null,
      el('div', { class: 'selos' },
        ...c.selos.map((s) => el('span', { class: `selo ${s.tipo}` }, s.rotulo)),
        c.situacao ? el('span', { class: `situacao ${c.situacao.tipo}` }, c.situacao.rotulo) : null,
        c.contagem ? el('span', { class: 'contagem' }, c.contagem) : null,
      ),
    ),
    // Abre o Google Agenda já preenchido; o texto visível "Add à agenda" faz parte do nome acessível.
    c.agendaUrl
      ? el('div', { class: 'card-acoes' },
        el('a', { class: 'btn-agenda', href: c.agendaUrl, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Add à agenda: ${c.nome}` },
          iconeAgenda(), el('span', {}, 'Add à agenda')))
      : null,
  );
}
