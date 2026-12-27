// Regras do robots.txt (RFC 9309): o coletor só pede o que o site libera para robôs. Puro: recebe o texto.

/** Grupos do robots.txt: [{ agentes: ['*'], regras: [{ libera, caminho }] }]. */
function grupos(texto) {
  const lista = [];
  let atual = null;
  let lendoAgentes = false;
  // Sem expressão regular nas linhas: um arquivo torto não pode prender a função. A norma pede ler pelo menos 500 KB.
  for (const bruta of String(texto).slice(0, 500_000).split('\n')) {
    const jogo = bruta.indexOf('#');
    const linha = jogo < 0 ? bruta : bruta.slice(0, jogo);
    const dois = linha.indexOf(':');
    if (dois < 0) continue;
    const k = linha.slice(0, dois).trim().toLowerCase();
    const valor = linha.slice(dois + 1).trim();
    if (k === 'user-agent') {
      if (!lendoAgentes) {
        atual = { agentes: [], regras: [] };
        lista.push(atual);
      }
      atual.agentes.push(valor.toLowerCase());
      lendoAgentes = true;
      continue;
    }
    if (k !== 'allow' && k !== 'disallow') continue;
    lendoAgentes = false;
    if (atual && valor) atual.regras.push({ libera: k === 'allow', caminho: valor });
  }
  return lista;
}

const casa = (padrao, caminho) => {
  const fimExato = padrao.endsWith('$');
  const partes = (fimExato ? padrao.slice(0, -1) : padrao).split('*');
  let pos = 0;
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    if (i === 0) {
      if (!caminho.startsWith(p)) return false;
      pos = p.length;
    } else {
      const achou = caminho.indexOf(p, pos);
      if (achou < 0) return false;
      pos = achou + p.length;
    }
  }
  if (!fimExato) return true;
  const ultima = partes[partes.length - 1];
  return partes.length === 1 ? caminho === ultima : caminho.endsWith(ultima);
};

/** O agente pode pedir este caminho? Vale a regra mais longa que casar; empate vai para o "allow". */
export function permitido(texto, caminho, agente = 'eventreader') {
  const todos = grupos(texto);
  const meus = todos.filter((g) => g.agentes.some((a) => a !== '*' && agente.toLowerCase().includes(a)));
  const usados = meus.length ? meus : todos.filter((g) => g.agentes.includes('*'));
  let melhor = null;
  for (const regra of usados.flatMap((g) => g.regras)) {
    if (!casa(regra.caminho, caminho)) continue;
    const peso = regra.caminho.length;
    if (!melhor || peso > melhor.peso || (peso === melhor.peso && regra.libera)) melhor = { peso, libera: regra.libera };
  }
  return melhor ? melhor.libera : true;
}
