// Criação de elementos. Todo texto entra por nó de texto (nunca como HTML).

/** Link que abre em outra aba, sem dar ao outro site acesso a esta. */
export const linkExterno = (url, texto, atributos = {}) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...atributos }, texto);

/** el('p', { class: 'meta' }, 'texto', outroElemento) */
export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (chave === 'class') no.className = valor;
    else if (chave.startsWith('on') && typeof valor === 'function') no.addEventListener(chave.slice(2), valor);
    else no.setAttribute(chave, valor === true ? '' : String(valor));
  }
  for (const filho of filhos.flat()) {
    if (filho === null || filho === undefined || filho === false) continue;
    no.append(filho instanceof Node ? filho : String(filho));
  }
  return no;
}
