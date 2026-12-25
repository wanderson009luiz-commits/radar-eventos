// Banco do coletor. Roda com a conexão da própria função (não é a API do usuário): só a chave do cron chega aqui.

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
        where f.url = ${url} limit 1`;
      return linha ?? null;
    },
    async mesmoDia(data, cidade) {
      const linhas = await sql`
        select nome from eventos.catalogo
        where data_inicio = ${data} and lower(coalesce(cidade, '')) = lower(coalesce(${cidade}, '')) and arquivado_em is null`;
      return linhas.map((l) => l.nome);
    },
    async inserir(i, hoje) {
      await sql.begin(async (tx) => {
        const [novo] = await tx`
          insert into eventos.catalogo (slug, nome, categoria, data_inicio, data_fim, hora_inicio, hora_fim, uf, cidade, local_endereco, data_confirmada, origem, checado_em)
          values (${i.slug}, ${i.nome}, ${i.categoria}, ${i.data_inicio}, ${i.data_fim}, ${i.hora_inicio}, ${i.hora_fim}, ${i.uf}, ${i.cidade}, ${i.local_endereco}, false, 'coleta', ${hoje})
          on conflict (slug) do nothing returning id`;
        if (!novo) return;
        await tx`insert into eventos.fontes_item (evento_id, rotulo, url, checado_em) values (${novo.id}, 'outra', ${i.url}, ${hoje})`;
      });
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
