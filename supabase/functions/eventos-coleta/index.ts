// Função "eventos-coleta": o pg_cron chama uma vez por dia com a chave guardada em eventos.config.
import postgres from 'npm:postgres@3.4.5';
import { coletar } from './coleta.js';
import { criarRepo } from './repo.js';

const buscar = async (url: string) => {
  const r = await fetch(url, { headers: { 'user-agent': 'RadarEventos/1.0 (leitor de calendario)' }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
};

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('metodo', { status: 405 });
  const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1, idle_timeout: 5 });
  try {
    const repo = criarRepo(sql);
    if (!(await repo.chaveConfere(req.headers.get('x-cron-key') ?? ''))) return new Response('nao autorizado', { status: 401 });
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const resumo = await coletar({ buscar, repo, hoje });
    console.log(JSON.stringify(resumo));
    return Response.json(resumo);
  } finally {
    await sql.end({ timeout: 2 });
  }
});
