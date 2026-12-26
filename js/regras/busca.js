// Busca ampla: monta os links de pesquisa (Google, notícias, Facebook, Instagram e X).
// São só links: a pesquisa abre no navegador da pessoa; o site não copia nada de lá.

const REDES = [
  ['Google', (q) => `https://www.google.com/search?q=${q}`],
  ['Notícias', (q) => `https://news.google.com/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR%3Apt-419`],
  ['Facebook', (q) => `https://www.facebook.com/search/top/?q=${q}`],
  ['Instagram', (q) => `https://www.instagram.com/explore/search/keyword/?q=${q}`],
  ['X', (q) => `https://x.com/search?q=${q}&f=live`],
];

/** Assuntos prontos do painel de busca: [nome do botão, texto pesquisado]. */
export const TEMAS = [
  ['Encontros', 'encontro de carros Recife'],
  ['Antigos', 'encontro de carros antigos Pernambuco'],
  ['Drift', 'drift Pernambuco'],
  ['Custom', 'encontro de carros rebaixados Recife'],
  ['Híbridos', 'evento carros híbridos e elétricos Recife'],
  ['Direção', 'palestra caixa de direção Recife'],
  ['Palestras', 'palestra automotiva SENAI SESC Pernambuco'],
];

/** 'texto' -> [{ rede, url }], um por rede; texto vazio -> []. */
export function linksDeBusca(termo) {
  const limpo = String(termo ?? '').replace(/\s+/g, ' ').trim();
  if (!limpo) return [];
  // Corta por caractere inteiro: cortar um emoji no meio faz o encodeURIComponent estourar.
  const q = encodeURIComponent(Array.from(limpo).slice(0, 120).join(''));
  return REDES.map(([rede, montar]) => ({ rede, url: montar(q) }));
}
