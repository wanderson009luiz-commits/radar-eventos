// Cartão de um evento na lista.
import { dadosDoCartao } from '../regras/lista.js?v=dev';
import { el, linkExterno } from './dom.js?v=dev';
import { acoesDeAgenda } from './agenda.js?v=dev';
import { distintivo } from './icones.js?v=dev';

/** google: o serviço do Google Agenda (js/google.js) ou null; sem ele o botão só abre o editor do Google. */
export function cartao(ev, hoje, google = null, hora = null) {
  const c = dadosDoCartao(ev, hoje, hora);
  return el('li', { class: c.agendaUrl ? 'card com-agenda' : 'card', 'data-slug': ev.slug },
    el('div', { class: 'card-data' }, el('span', { class: 'dia' }, c.dia), el('span', { class: 'mes' }, c.mes)),
    el('div', { class: 'card-corpo' },
      el('div', { class: 'cat' }, distintivo(c.categoria), c.categoriaRotulo),
      el('h3', {}, c.nome),
      el('p', { class: 'meta' }, el('strong', {}, c.datas), c.horario ? ` · ${c.horario}` : ''),
      // Praça, parque ou pavilhão: é o que leva até lá.
      c.endereco ? el('p', { class: 'meta' }, c.endereco) : null,
      el('p', { class: 'meta' }, c.local, c.preco ? ` · ${c.preco}` : ''),
      c.costuma ? el('p', { class: 'meta' }, c.costuma) : null,
      // Um toque para o perfil do organizador (confirmar data, ver fotos) e para o site oficial.
      c.instagram || c.site
        ? el('p', { class: 'meta links' },
          c.instagram ? el('a', { href: c.instagram.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Instagram ${c.instagram.rotulo}` }, `Instagram ${c.instagram.rotulo}`) : null,
          c.site ? el('a', { href: c.site, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Site oficial: ${c.nome}` }, 'Site oficial') : null)
        : null,
      // De onde veio a informação (site ou notícia), para conferir antes de ir.
      c.fontes.length ? el('p', { class: 'meta fontes' }, 'Fonte:', c.fontes.map((f) => linkExterno(f.url, f.rotulo))) : null,
      el('div', { class: 'selos' },
        ...c.selos.map((s) => el('span', { class: `selo ${s.tipo}` }, s.rotulo)),
        c.situacao ? el('span', { class: `situacao ${c.situacao.tipo}` }, c.situacao.rotulo) : null,
        c.contagem ? el('span', { class: 'contagem' }, c.contagem) : null,
      ),
    ),
    c.agendaUrl ? acoesDeAgenda({ ev, nome: c.nome, linkEditor: c.agendaUrl, google }) : null,
  );
}
