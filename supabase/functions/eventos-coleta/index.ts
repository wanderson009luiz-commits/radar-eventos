// Função "eventos-coleta": o pg_cron chama com a chave guardada em eventos.config e diz o grupo da vez no corpo:
// 'agenda' (calendários com data; é o padrão), 'calendario' (agenda dos clubes, que abre uma página por evento),
// 'busca' (buscadores na internet) ou 'noticias' (jornais e feeds).
import postgres from 'npm:postgres@3.4.5';
import { coletar } from './coleta.js';
import { detectarRecorrencia, extrairDatas, extrairLocal } from './extrair.js';
import { pedidosDeAgenda, pedidosDeBusca, pedidosDeCalendario, pedidosDeNoticias } from './fontes.js';
import { comLimite } from './rede.js';
import { avaliar } from './relevancia.js';
import { criarRepo } from './repo.js';
import { varrer } from './varredura.js';

const AGENTE = 'event-reader/1.0 (leitor de calendario)';
const LIMITE_MS = 115_000; // o pg_cron espera 120 s e a função tem 150 s

const http = async (url: string, init: RequestInit = {}) =>
  comLimite(await fetch(url, {
    ...init,
    headers: { 'user-agent': AGENTE, ...((init.headers as Record<string, string>) ?? {}) },
    signal: AbortSignal.timeout(15_000),
  }));

const buscar = async (url: string) => {
  const r = await http(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
};

const GRUPOS = ['agenda', 'calendario', 'busca', 'noticias'];
const inteiro = (v: unknown, min: number, max: number, padrao: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : padrao;

async function rodar(grupo: string, corpo: Record<string, unknown> | null, repo: ReturnType<typeof criarRepo>, hoje: string) {
  const comum = { grupo, http, repo, hoje, deps: { avaliar, extrairDatas, extrairLocal, detectarRecorrencia } };
  if (grupo === 'busca') {
    const chaves = { keenable: Deno.env.get('KEENABLE_API_KEY'), tavily: Deno.env.get('TAVILY_API_KEY') };
    return await varrer({ ...comum, pedidos: pedidosDeBusca({ hoje, chaves }) });
  }
  if (grupo === 'noticias') return await varrer({ ...comum, pedidos: pedidosDeNoticias() });
  if (grupo === 'calendario') {
    // Na primeira carga chama-se com {"dias": 800, "pular": 0, 60, 120...}; no dia a dia só o que mudou.
    const pedidos = pedidosDeCalendario({ hoje, dias: inteiro(corpo?.dias, 1, 800, 3), pular: inteiro(corpo?.pular, 0, 2000, 0) });
    return await varrer({ ...comum, pedidos });
  }
  const inicio = Date.now();
  const c = await coletar({ buscar, repo, hoje });
  return await varrer({
    ...comum,
    pedidos: pedidosDeAgenda({ hoje }),
    limiteMs: Math.max(10_000, LIMITE_MS - (Date.now() - inicio)),
    inicial: {
      eventos_novos: c.novos, atualizados: c.atualizados, ignorados: c.ignorados, falhas: c.falhas,
      responderam: c.paginas ? ['colecionadores'] : [],
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('metodo', { status: 405 });
  const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1, idle_timeout: 5 });
  try {
    const repo = criarRepo(sql);
    if (!(await repo.chaveConfere(req.headers.get('x-cron-key') ?? ''))) return new Response('nao autorizado', { status: 401 });
    const corpo = await req.json().catch(() => null);
    const grupo = GRUPOS.includes(corpo?.grupo) ? corpo.grupo : 'agenda';
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(new Date());
    const resumo = await rodar(grupo, corpo, repo, hoje);
    console.log(JSON.stringify(resumo));
    return Response.json(resumo);
  } catch (e) {
    console.error(String((e as Error)?.message ?? e));
    return new Response('erro', { status: 500 });
  } finally {
    await sql.end({ timeout: 2 });
  }
});
