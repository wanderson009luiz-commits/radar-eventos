// Roda um grupo da busca automática: pede cada fonte (respeitando robots.txt nos sites e 1 pedido por segundo por
// servidor), classifica, tira repetidos, grava o que é novo e registra a execução. Rede, banco e relógio entram por
// parâmetro, para testar sem nada disso.
import { classificar, limpo, mesmoAssunto, semRepetidos, urlLimpa } from './pipeline.js';
import { parecido } from './coleta.js';
import { permitido } from './robots.js';

export const AGENTE = 'eventreader';
const INTERVALO_MS = 1000;

/** Identificador estável do item achado numa agenda: a fonte, o fim do endereço e a data. */
export function slugDoItem(item) {
  const fim = String(item.url).split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
  const limpo = fim.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${item.motor}-${limpo.slice(0, 90)}-${item.data_inicio}`.replace(/-+/g, '-');
}

/** Para cada origem, lê o robots.txt uma vez: sem arquivo (404/410) pode; erro ou fora do ar, não pode. */
function porteiro(http) {
  const lidos = new Map();
  return async (endereco) => {
    const u = new URL(endereco);
    if (!lidos.has(u.origin)) {
      try {
        const r = await http(`${u.origin}/robots.txt`);
        lidos.set(u.origin, r.ok ? await r.text() : r.status === 404 || r.status === 410 ? '' : null);
      } catch {
        lidos.set(u.origin, null);
      }
    }
    const texto = lidos.get(u.origin);
    return texto !== null && permitido(texto, u.pathname + u.search, AGENTE);
  };
}

/**
 * pedidos: lista de { id, motor, url, init?, robots?, ler(corpo), seguir?(corpo) }. http: como fetch. repo: porUrl, mesmoDia, inserir,
 * atualizar, achadosRecentes, inserirAchado, registrarExecucao. deps: avaliar, extrairDatas, extrairLocal, detectarRecorrencia.
 * inicial: contagens de uma coleta que já rodou neste grupo.
 */
export async function varrer({
  grupo, pedidos, http, repo, hoje, deps, inicial = {},
  pausa = (ms) => new Promise((r) => setTimeout(r, ms)), agora = Date.now, limiteMs = 100_000,
}) {
  const comecou = agora();
  const resumo = {
    grupo, hoje, eventos_novos: inicial.eventos_novos ?? 0, atualizados: inicial.atualizados ?? 0, achados_novos: 0,
    ignorados: { ...(inicial.ignorados ?? {}) }, falhas: (inicial.falhas ?? []).map(limpo),
  };
  const pular = (motivo) => { resumo.ignorados[motivo] = (resumo.ignorados[motivo] ?? 0) + 1; };
  const responderam = new Set(inicial.responderam ?? []);
  const falharam = new Set();
  const podeLer = porteiro(http);

  // Uma fila por servidor (1 pedido por segundo em cada); servidores diferentes andam ao mesmo tempo.
  const filas = new Map();
  pedidos.forEach((pedido, i) => {
    const servidor = new URL(pedido.url).host;
    if (!filas.has(servidor)) filas.set(servidor, []);
    filas.get(servidor).push([i, pedido]);
  });
  const lidos = pedidos.map(() => []);
  await Promise.all([...filas.values()].map(async (fila) => {
    let ultimo = -INTERVALO_MS;
    for (const [i, pedido] of fila) {
      if (agora() - comecou > limiteMs) {
        resumo.falhas.push(`${pedido.id}: ficou para a próxima (tempo)`);
        continue;
      }
      try {
        const espera = ultimo + INTERVALO_MS - agora();
        if (espera > 0) await pausa(espera);
        if (pedido.robots && !(await podeLer(pedido.url))) throw new Error('robots.txt não permite');
        ultimo = agora();
        const r = await http(pedido.url, pedido.init);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const corpo = await r.text();
        lidos[i] = pedido.ler(corpo);
        // Fonte em duas etapas: a resposta diz o próximo pedido (no mesmo servidor).
        for (const proximo of pedido.seguir?.(corpo) ?? []) fila.push([lidos.push([]) - 1, proximo]);
        responderam.add(pedido.motor);
      } catch (e) {
        falharam.add(pedido.motor);
        resumo.falhas.push(`${pedido.id}: ${String(e?.message ?? e).slice(0, 120)}`);
      }
    }
  }));
  const candidatos = lidos.flat();

  // Um item torto (ou recusado pelo banco) vira uma linha de falha, sem derrubar os outros.
  const falha = (onde, e) => resumo.falhas.push(limpo(`${onde}: ${e?.message ?? e}`).slice(0, 200));
  // Classificar é a parte cara e a função tem pouco tempo de processador: o repetido e o já achado saem antes.
  const conhecidos = await repo.achadosRecentes();
  const jaAchados = new Set(conhecidos.map((k) => k.url));
  const iguais = new Set();
  const eventos = new Map();
  const achados = [];
  for (const c of candidatos) {
    try {
      const chave = JSON.stringify([c.url, c.titulo, c.resumo, c.evento]);
      if (iguais.has(chave)) { pular('repetido'); continue; }
      iguais.add(chave);
      if (!c.evento && jaAchados.has(urlLimpa(c.url))) { pular('ja_achado'); continue; }
      const r = classificar(c, { hoje, ...deps });
      if (r.destino === 'evento') eventos.set(r.item.url, r.item);
      else if (r.destino === 'achado') achados.push(r.achado);
      else pular(r.motivo);
    } catch (e) {
      falha(c?.url, e);
    }
  }

  for (const item of eventos.values()) {
    try {
      const existente = await repo.porUrl(item.url);
      if (existente) {
        const mudou = existente.data_inicio !== item.data_inicio || (item.cancelado && existente.situacao_manual !== 'cancelado');
        if (existente.origem === 'coleta' && mudou) {
          await repo.atualizar(existente.id, item);
          resumo.atualizados++;
        } else pular('ja_estava');
      } else if (item.cancelado) pular('cancelado');
      // Sem cidade a comparação é pelo estado: aí só é o mesmo se os nomes dividem alguma palavra.
      else if (parecido(await repo.mesmoDia(item.data_inicio, item.cidade, item.uf), item.nome, { exigirPalavra: !item.cidade })) pular('repetido');
      else {
        await repo.inserir({ ...item, slug: slugDoItem(item) }, hoje);
        resumo.eventos_novos++;
      }
    } catch (e) {
      falha(item.url, e);
    }
  }

  const unicos = semRepetidos(achados);
  for (let i = unicos.length; i < achados.length; i++) pular('repetido');
  for (const a of unicos) {
    try {
      if (conhecidos.some((k) => k.url === a.url || mesmoAssunto(k, a))) pular('ja_achado');
      else if (await repo.porUrl(a.url)) pular('ja_na_agenda');
      else if (a.data_inicio && a.cidade && parecido(await repo.mesmoDia(a.data_inicio, a.cidade, a.uf), a.titulo)) pular('ja_na_agenda');
      else if (await repo.inserirAchado(a)) {
        resumo.achados_novos++;
        conhecidos.push(a);
      }
    } catch (e) {
      falha(a.url, e);
    }
  }

  resumo.fontes_ok = responderam.size;
  resumo.fontes_falha = [...falharam].filter((m) => !responderam.has(m)).length;
  resumo.falhas = resumo.falhas.slice(0, 40);
  await repo.registrarExecucao(resumo);
  return resumo;
}
