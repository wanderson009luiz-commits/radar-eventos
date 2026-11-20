// Lógica da função "eventos", com banco e autenticação injetáveis (para testar sem rede).
// Rotas: GET /saude (público) e GET /dados (exige o token do Supabase Auth).

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const TEXTO_HEADERS = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };

function cabecalhosCors(origem, origensPermitidas) {
  const h = { vary: 'Origin' };
  if (origem && origensPermitidas.includes(origem)) {
    h['access-control-allow-origin'] = origem;
    h['access-control-allow-methods'] = 'GET, OPTIONS';
    h['access-control-allow-headers'] = 'authorization, content-type, apikey, x-client-info';
    h['access-control-max-age'] = '86400';
  }
  return h;
}

/**
 * @param {{ repo: { dados(userId: string): Promise<object> },
 *           verificarToken(token: string): Promise<{ id: string } | null>,
 *           origensPermitidas: string[], agora?: () => Date }} deps
 * @returns {(req: Request) => Promise<Response>}
 */
export function criarHandler({ repo, verificarToken, origensPermitidas, agora = () => new Date() }) {
  return async function handler(req) {
    const cors = cabecalhosCors(req.headers.get('origin'), origensPermitidas);
    const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, ...JSON_HEADERS } });
    const texto = (corpo, status = 200) => new Response(corpo, { status, headers: { ...cors, ...TEXTO_HEADERS } });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const rota = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();

      if (rota === 'saude') {
        if (req.method !== 'GET') return texto('Use GET.', 405);
        return json({ ok: true });
      }

      if (rota === 'dados') {
        if (req.method !== 'GET') return texto('Use GET.', 405);
        const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
        const usuario = m ? await verificarToken(m[1]) : null;
        if (!usuario) return json({ erro: 'sessão inválida' }, 401);
        const dados = await repo.dados(usuario.id);
        return json({
          gerado_em: agora().toISOString(),
          usuario: { id: usuario.id, admin: dados.admin === true },
          catalogo: dados.catalogo,
          marcas: dados.marcas,
          checklist: dados.checklist,
          contatos: dados.contatos,
        });
      }

      return texto('Rota não encontrada.', 404);
    } catch (e) {
      console.error(e);
      return texto('Erro interno.', 500);
    }
  };
}
