// Função "eventos": a única porta de acesso ao schema eventos. Rotas: /saude e /dados.
import postgres from 'npm:postgres@3.4.5';
import { criarHandler } from './handlers.js';
import { criarVerificador } from './autenticar.js';
import { criarRepo } from './repo.js';

const ORIGENS_PERMITIDAS = ['https://wanderson009luiz-commits.github.io'];

let sql: ReturnType<typeof postgres> | null = null;
function conexao() {
  if (!sql) sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 5 });
  return sql;
}

const verificarToken = criarVerificador({
  url: Deno.env.get('SUPABASE_URL')!,
  anonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
});

Deno.serve(
  criarHandler({
    repo: { dados: (userId: string) => criarRepo(conexao()).dados(userId) },
    verificarToken,
    origensPermitidas: ORIGENS_PERMITIDAS,
  }),
);
