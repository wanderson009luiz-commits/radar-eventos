// Coletor diário: lê o calendário do Colecionadores de Histórias (JSON-LD) dos estados do Nordeste e grava o que é novo.
// Só fatos e o link (o site protege textos e fotos). Nada de curso, moto, caminhão ou ônibus. Rede e banco entram por
// parâmetro, para testar sem nada disso.
import { conteudoProibido, palavras } from './filtros.js';

export const BASE = 'https://www.colecionadoresdehistorias.com.br/eventos';
export const ESTADOS = Object.freeze({
  PE: 'pernambuco', PB: 'paraiba', AL: 'alagoas', SE: 'sergipe', BA: 'bahia', CE: 'ceara', RN: 'rio-grande-do-norte', PI: 'piaui', MA: 'maranhao',
});

/** Todos os objetos Event dos blocos JSON-LD da página (também dentro de ItemList e @graph). Bloco quebrado é ignorado. */
export function lerEventos(html) {
  const achados = [];
  const andar = (o) => {
    if (Array.isArray(o)) o.forEach(andar);
    else if (o && typeof o === 'object') {
      if (o['@type'] === 'Event') achados.push(o);
      else Object.values(o).forEach(andar);
    }
  };
  // Cada pedaço termina num </script>: procurando a abertura assim o custo é linear, mesmo com HTML torto.
  for (const pedaco of String(html).split('</script>').slice(0, -1)) {
    for (let i = pedaco.indexOf('<script'); i >= 0; i = pedaco.indexOf('<script', i + 7)) {
      const abertura = pedaco.slice(i, i + 500);
      const fim = abertura.indexOf('>');
      if (fim < 0 || !/type=["']application\/ld\+json["']/.test(abertura.slice(0, fim))) continue;
      try { andar(JSON.parse(pedaco.slice(i + fim + 1))); } catch { /* bloco quebrado */ }
      break;
    }
  }
  return achados;
}

/** '2027-02-10T09:00:00-03:00' vira { data, hora }; meia-noite ou hora impossível não vira horário; data impossível vira null. */
export function partesData(iso) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso ?? ''));
  if (!m) return null;
  const t = Date.parse(`${m[1]}T12:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== m[1]) return null;
  const hora = m[2] && Number(m[2]) < 24 && Number(m[3]) < 60 ? `${m[2]}:${m[3]}` : null;
  return { data: m[1], hora: hora === '00:00' ? null : hora };
}

export function categoriaDe(nome) {
  const p = new Set(palavras(nome));
  if (['palestra', 'palestras', 'congresso', 'forum', 'seminario', 'simposio'].some((x) => p.has(x))) return 'palestra';
  if (['feira', 'festival', 'salao', 'show', 'expo', 'exposicao'].some((x) => p.has(x))) return 'evento';
  return 'encontro';
}

export function slugDe(url) {
  const fim = String(url).split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
  const limpo = fim.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `cdh-${limpo}`.slice(0, 120).replace(/-+$/, '');
}

/** Item do catálogo a partir da entrada da lista (ev) e da página do evento (detalhe); ou { motivo } para pular. */
export function paraItem(ev, detalhe, { uf, hoje }) {
  const e = { ...ev, ...(detalhe ?? {}) };
  const endereco = e.location?.address ?? {};
  if (String(endereco.addressRegion ?? '').toUpperCase() !== uf) return { motivo: 'outro_estado' };
  const nome = String(e.name ?? '').replace(/\s+/g, ' ').trim();
  if (nome.length < 3) return { motivo: 'sem_nome' };
  const url = String(e.url ?? ev.url ?? '');
  if (!url.startsWith(`${BASE}/`)) return { motivo: 'sem_link' };
  const filtro = conteudoProibido([nome, e.description, e.location?.name].join(' '));
  if (filtro.proibido) return { motivo: filtro.motivo };
  const inicio = partesData(e.startDate);
  if (!inicio) return { motivo: 'data_invalida' };
  let fim = partesData(e.endDate);
  if (fim && fim.data < inicio.data) fim = null;
  if ((fim?.data ?? inicio.data) < hoje) return { motivo: 'passou' };
  const umDia = !fim || fim.data === inicio.data;
  const cidade = String(endereco.addressLocality ?? '').trim().slice(0, 80) || null;
  const local = String(e.location?.name ?? '').trim();
  return {
    item: {
      slug: slugDe(url),
      nome: nome.slice(0, 160),
      categoria: categoriaDe(nome),
      data_inicio: inicio.data,
      data_fim: umDia ? null : fim.data,
      hora_inicio: umDia ? inicio.hora : null,
      hora_fim: umDia && fim?.hora && inicio.hora && fim.hora > inicio.hora ? fim.hora : null,
      uf,
      cidade,
      local_endereco: local && local !== cidade ? local.slice(0, 200) : null,
      cancelado: /EventCancelled/.test(String(e.eventStatus ?? '')),
      url,
    },
  };
}

// Palavras que quase todo encontro tem: não servem para dizer se dois nomes são o mesmo evento.
const COMUNS = new Set(['encontro', 'encontros', 'carro', 'carros', 'antigo', 'antigos', 'veiculos', 'anual', 'edicao', 'evento', 'clube', 'amigos']);
const marcantes = (nome) => palavras(nome).filter((p) => p.length >= 4 && !COMUNS.has(p));

/**
 * Mesmo dia e mesmo lugar já filtrados: é repetido se os nomes dividem uma palavra marcante, ou se um deles não tem
 * nenhuma. exigirPalavra: quando só se sabe o estado, nome genérico não basta para dizer que é o mesmo.
 */
export function parecido(nomes, nome, { exigirPalavra = false } = {}) {
  const meu = marcantes(nome);
  return nomes.some((outro) => {
    const dele = marcantes(outro);
    return (!exigirPalavra && (!meu.length || !dele.length)) || meu.some((p) => dele.includes(p));
  });
}

const menosDias = (hoje, n) => new Date(Date.parse(`${hoje}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * Percorre os estados e grava o que é novo. repo: porUrl, mesmoDia, inserir, atualizar. Só mexe no que veio da própria
 * coleta: o que foi cadastrado à mão nunca é alterado.
 */
export async function coletar({ buscar, repo, hoje, estados = ESTADOS, pausa = () => new Promise((r) => setTimeout(r, 1000)) }) {
  const resumo = { hoje, paginas: 0, novos: 0, atualizados: 0, ignorados: {}, falhas: [] };
  const pular = (motivo) => { resumo.ignorados[motivo] = (resumo.ignorados[motivo] ?? 0) + 1; };
  const vistas = new Set();
  for (const [uf, caminho] of Object.entries(estados)) {
    let eventos;
    try {
      eventos = lerEventos(await buscar(`${BASE}/${caminho}`));
      resumo.paginas++;
    } catch (e) {
      resumo.falhas.push(`${uf}: ${e.message}`);
      continue;
    }
    for (const ev of eventos) {
      const url = String(ev.url ?? '');
      if (vistas.has(url)) continue;
      vistas.add(url);
      // O endereço vem de dentro da página: só se abre o que é do próprio calendário.
      if (!url.startsWith(`${BASE}/`)) { pular('link_de_fora'); continue; }
      // Um item estragado vira uma falha anotada; os outros seguem.
      try {
        // Triagem barata pela lista, antes de abrir a página do evento.
        if (String(ev.location?.address?.addressRegion ?? '').toUpperCase() !== uf) { pular('outro_estado'); continue; }
        const barrado = conteudoProibido(String(ev.name ?? ''));
        if (barrado.proibido) { pular(barrado.motivo); continue; }
        if (String(ev.startDate ?? '').slice(0, 10) < menosDias(hoje, 7)) { pular('passou'); continue; }
        await pausa();
        const detalhe = lerEventos(await buscar(url)).find((d) => d.url === url || d.name === ev.name) ?? null;
        const r = paraItem(ev, detalhe, { uf, hoje });
        if (r.motivo) { pular(r.motivo); continue; }
        const { item } = r;
        const existente = await repo.porUrl(url);
        if (existente) {
          const mudou = existente.data_inicio !== item.data_inicio || (item.cancelado && existente.situacao_manual !== 'cancelado');
          if (existente.origem === 'coleta' && mudou) {
            await repo.atualizar(existente.id, item);
            resumo.atualizados++;
          } else pular('ja_estava');
          continue;
        }
        if (item.cancelado) { pular('cancelado'); continue; }
        // Sem cidade a comparação é pelo estado: aí só é o mesmo se os nomes dividem alguma palavra.
        if (parecido(await repo.mesmoDia(item.data_inicio, item.cidade, item.uf), item.nome, { exigirPalavra: !item.cidade })) { pular('repetido'); continue; }
        await repo.inserir(item, hoje);
        resumo.novos++;
      } catch (e) {
        resumo.falhas.push(`${url}: ${String(e?.message ?? e).slice(0, 120)}`);
      }
    }
    await pausa();
  }
  return resumo;
}
