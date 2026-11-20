// Armazenamento do navegador que nunca quebra: se o navegador bloquear, ler devolve null e gravar não faz nada.
export const guardar = {
  ler(chave) { try { return localStorage.getItem(chave); } catch { return null; } },
  gravar(chave, valor) { try { localStorage.setItem(chave, valor); } catch { /* sem armazenamento */ } },
  apagar(chave) { try { localStorage.removeItem(chave); } catch { /* idem */ } },
};
