// Valida o token do Supabase Auth perguntando ao próprio Auth (funciona com qualquer tipo de chave de assinatura).

/**
 * @param {{ url: string, anonKey: string, fetchFn?: typeof fetch }} opcoes
 * @returns {(token: string) => Promise<{ id: string } | null>} null = token recusado; lança se o Auth falhar.
 */
export function criarVerificador({ url, anonKey, fetchFn = fetch }) {
  return async function verificarToken(token) {
    const r = await fetchFn(`${url}/auth/v1/user`, {
      headers: { authorization: `Bearer ${token}`, apikey: anonKey },
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 401 || r.status === 403) return null;
    if (!r.ok) throw new Error(`Auth respondeu ${r.status}`);
    const usuario = await r.json();
    return typeof usuario?.id === 'string' ? { id: usuario.id } : null;
  };
}
