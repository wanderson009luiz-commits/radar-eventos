// Resposta de um site de fora com tamanho limitado: um corpo gigante (ou uma bomba de compressão) não enche a memória.
export const LIMITE_BYTES = 4_000_000;

export async function comLimite(resposta, max = LIMITE_BYTES) {
  if (!resposta.body) return resposta;
  const pedacos = [];
  let total = 0;
  // Sair do laço com erro já cancela o resto do corpo.
  for await (const pedaco of resposta.body) {
    total += pedaco.byteLength;
    if (total > max) throw new Error('resposta grande demais');
    pedacos.push(pedaco);
  }
  return new Response(new Blob(pedacos), { status: resposta.status, headers: resposta.headers });
}
