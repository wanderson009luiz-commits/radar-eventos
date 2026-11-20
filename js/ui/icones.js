// Ícones das categorias no estilo das capas dos destaques do Instagram: traço de 24x24 sobre círculo amarelo.
// Encontros = três pessoas, Palestras = microfone, Eventos = bandeira quadriculada.

const CHEIO = { fill: 'currentColor', stroke: 'none' };

export const ICONES = Object.freeze({
  evento: [
    { tag: 'path', attrs: { d: 'M7 4.5V20M4.8 20h4.4' } },
    { tag: 'rect', attrs: { x: 8, y: 5.5, width: 10, height: 7.5, rx: 0.8 } },
    { tag: 'rect', attrs: { x: 8, y: 5.5, width: 2.5, height: 2.5, ...CHEIO } },
    { tag: 'rect', attrs: { x: 13, y: 5.5, width: 2.5, height: 2.5, ...CHEIO } },
    { tag: 'rect', attrs: { x: 10.5, y: 8, width: 2.5, height: 2.5, ...CHEIO } },
    { tag: 'rect', attrs: { x: 15.5, y: 8, width: 2.5, height: 2.5, ...CHEIO } },
    { tag: 'rect', attrs: { x: 8, y: 10.5, width: 2.5, height: 2.5, ...CHEIO } },
    { tag: 'rect', attrs: { x: 13, y: 10.5, width: 2.5, height: 2.5, ...CHEIO } },
  ],
  encontro: [
    { tag: 'circle', attrs: { cx: 12, cy: 7, r: 2.6 } },
    { tag: 'circle', attrs: { cx: 5.6, cy: 9.2, r: 1.9 } },
    { tag: 'circle', attrs: { cx: 18.4, cy: 9.2, r: 1.9 } },
    { tag: 'path', attrs: { d: 'M8 19.5v-3.2a4 4 0 0 1 8 0v3.2z' } },
    { tag: 'path', attrs: { d: 'M3.2 18v-2.1a2.9 2.9 0 0 1 3.4-2.8' } },
    { tag: 'path', attrs: { d: 'M20.8 18v-2.1a2.9 2.9 0 0 0-3.4-2.8' } },
  ],
  palestra: [
    { tag: 'rect', attrs: { x: 9, y: 3.5, width: 6, height: 10, rx: 3 } },
    { tag: 'path', attrs: { d: 'M9 7.2h6M9 9.8h6' } },
    { tag: 'path', attrs: { d: 'M5.8 11.5a6.2 6.2 0 0 0 12.4 0' } },
    { tag: 'path', attrs: { d: 'M12 17.7v2.8M9 20.5h6' } },
  ],
});

const NS = 'http://www.w3.org/2000/svg';

/** SVG do ícone da categoria ('evento' | 'encontro' | 'palestra'). Usa a cor do texto (currentColor). */
export function icone(nome) {
  const formas = ICONES[nome];
  if (!formas) throw new RangeError(`ícone desconhecido: ${nome}`);
  const svg = document.createElementNS(NS, 'svg');
  const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' };
  for (const [k, v] of Object.entries(base)) svg.setAttribute(k, String(v));
  for (const forma of formas) {
    const el = document.createElementNS(NS, forma.tag);
    for (const [k, v] of Object.entries(forma.attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  }
  return svg;
}

/** Círculo amarelo com o ícone preto dentro (o "distintivo" da categoria). */
export function distintivo(nome) {
  const span = document.createElement('span');
  span.className = 'distintivo';
  span.dataset.categoria = nome;
  span.append(icone(nome));
  return span;
}
