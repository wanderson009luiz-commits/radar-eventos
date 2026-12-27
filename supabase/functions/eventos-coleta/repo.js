// Banco do coletor. Roda com a conexão da própria função (não é a API do usuário): só a chave do cron chega aqui.
import { limpo } from './pipeline.js';

// O banco recusa o caractere nulo: todo texto de fora passa por aqui antes de ser gravado.
const semControle = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? limpo(v) : v]));

/** @param {any} sql cliente npm:postgres */
export function criarRepo(sql) {
  return {
    async chaveConfere(chave) {
      if (String(chave).length < 20) return false;
      const linhas = await sql`select 1 from eventos.config where id = 1 and cron_key = ${chave}`;
      return linhas.length === 1;
    },
    async porUrl(url) {
      const [linha] = await sql`
        select c.id, c.origem, c.data_inicio::text as data_inicio, c.situacao_manual
        from eventos.catalogo c join eventos.fontes_item f on f.evento_id = c.id
        where rtrim(f.url, '/') = rtrim(${url}, '/') limit 1`;
      return linha ?? null;
    },
    /** Nomes dos eventos da mesma data na mesma cidade; faltando a cidade de um dos lados, no mesmo estado. */
    async mesmoDia(data, cidade, uf) {
      const linhas = await sql`
        select nome from eventos.catalogo
        where data_inicio = ${data} and arquivado_em is null
          and (lower(cidade) = lower(${cidade ?? null}::text)
            or ((cidade is null or ${cidade ?? null}::text is null) and uf = ${uf ?? null}::text))`;
      return linhas.map((l) => l.nome);
    },
    async inserir(item, hoje) {
      const i = semControle(item);
      await sql.begin(async (tx) => {
        const [novo] = await tx`
          insert into eventos.catalogo (slug, nome, categoria, data_inicio, data_fim, hora_inicio, hora_fim, uf, cidade, local_endereco, data_confirmada, origem, checado_em)
          values (${i.slug}, ${i.nome}, ${i.categoria}, ${i.data_inicio}, ${i.data_fim}, ${i.hora_inicio}, ${i.hora_fim}, ${i.uf}, ${i.cidade}, ${i.local_endereco}, false, 'coleta', ${hoje})
          on conflict (slug) do nothing returning id`;
        if (!novo) return;
        await tx`insert into eventos.fontes_item (evento_id, rotulo, url, checado_em) values (${novo.id}, 'outra', ${i.url}, ${hoje})`;
      });
    },
    /** O que a busca já achou nos últimos meses (ocultos inclusive: o que a pessoa escondeu não volta com outro link). */
    async achadosRecentes() {
      return await sql`
        select url, titulo, data_inicio::text as data_inicio, uf, cidade from eventos.achados
        where achado_em > now() - interval '180 days'`;
    },
    async inserirAchado(achado) {
      const a = semControle(achado);
      const linhas = await sql`
        insert into eventos.achados (url, titulo, fonte, motor, categoria, uf, cidade, data_inicio, data_fim, publicado_em, recorrencia, pontos)
        values (${a.url}, ${a.titulo}, ${a.fonte}, ${a.motor}, ${a.categoria}, ${a.uf}, ${a.cidade}, ${a.data_inicio}, ${a.data_fim}, ${a.publicado_em}, ${a.recorrencia ?? null}, ${a.pontos})
        on conflict (url) do nothing returning id`;
      return linhas.length === 1;
    },
    async registrarExecucao(r) {
      await sql`
        insert into eventos.execucoes (grupo, fontes_ok, fontes_falha, eventos_novos, achados_novos, detalhes)
        values (${r.grupo}, ${r.fontes_ok}, ${r.fontes_falha}, ${r.eventos_novos}, ${r.achados_novos},
          ${sql.json({ atualizados: r.atualizados, ignorados: r.ignorados, falhas: r.falhas })})`;
    },
    async atualizar(id, i) {
      await sql`
        update eventos.catalogo set
          data_inicio = ${i.data_inicio}, data_fim = ${i.data_fim}, hora_inicio = ${i.hora_inicio}, hora_fim = ${i.hora_fim},
          situacao_manual = ${i.cancelado ? 'cancelado' : null}, checado_em = current_date, atualizado_em = now()
        where id = ${id}`;
    },
  };
}
