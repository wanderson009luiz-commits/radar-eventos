-- Busca automática: o que o coletor acha na internet e ainda não tem data confiável ("achados"), o que cada pessoa
-- ocultou e o registro de cada busca. Só o coletor (conexão direta do servidor) grava achados e execuções.

create table eventos.achados (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https://' and char_length(url) <= 600),
  titulo text not null check (char_length(titulo) between 3 and 200),
  fonte text not null check (char_length(fonte) between 1 and 80),
  motor text not null check (char_length(motor) between 1 and 40),
  categoria text not null check (categoria in ('evento', 'encontro', 'palestra')),
  uf text check (uf ~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$'),
  cidade text check (char_length(cidade) <= 80),
  data_inicio date,
  data_fim date,
  publicado_em date,
  recorrencia text check (char_length(recorrencia) <= 120),
  pontos smallint not null default 0,
  achado_em timestamptz not null default now(),
  constraint achados_datas_ordem check (data_fim is null or (data_inicio is not null and data_fim >= data_inicio))
);
create index achados_recentes_idx on eventos.achados (achado_em desc);

create table eventos.achados_ocultos (
  user_id uuid not null references auth.users (id) on delete cascade,
  achado_id uuid not null references eventos.achados (id) on delete cascade,
  ocultado_em timestamptz not null default now(),
  primary key (user_id, achado_id)
);
create index achados_ocultos_achado_idx on eventos.achados_ocultos (achado_id);

create table eventos.execucoes (
  id bigserial primary key,
  quando timestamptz not null default now(),
  grupo text not null check (char_length(grupo) between 1 and 30),
  fontes_ok int not null default 0,
  fontes_falha int not null default 0,
  eventos_novos int not null default 0,
  achados_novos int not null default 0,
  detalhes jsonb not null default '{}'
);
create index execucoes_grupo_idx on eventos.execucoes (grupo, quando desc);

alter table eventos.achados enable row level security;
alter table eventos.achados_ocultos enable row level security;
alter table eventos.execucoes enable row level security;

create policy achados_leitura on eventos.achados for select to authenticated using (true);
create policy ocultos_do_dono on eventos.achados_ocultos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy execucoes_leitura on eventos.execucoes for select to authenticated using (true);

revoke all on eventos.achados, eventos.achados_ocultos, eventos.execucoes from public, anon, authenticated;
revoke all on sequence eventos.execucoes_id_seq from public, anon, authenticated;
grant select on eventos.achados, eventos.execucoes to authenticated;
grant select, insert, delete on eventos.achados_ocultos to authenticated;

-- Tudo que a tela precisa, agora com os achados (sem os ocultos e sem os que já passaram) e o resumo da última busca.
create or replace function eventos.dados_do_usuario() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'admin', eventos.eh_admin(),
    'catalogo', coalesce((
      select jsonb_agg(
        (to_jsonb(c) - 'dedupe_chave') || jsonb_build_object('fontes', coalesce((
          select jsonb_agg(jsonb_build_object('rotulo', f.rotulo, 'url', f.url, 'checado_em', f.checado_em) order by f.id)
          from eventos.fontes_item f where f.evento_id = c.id), '[]'::jsonb))
        order by c.data_inicio nulls last, c.nome)
      from eventos.catalogo c
      where c.revisao_estado = 'aprovado' and c.arquivado_em is null), '[]'::jsonb),
    'marcas', coalesce((select jsonb_agg(to_jsonb(m)) from eventos.marcas m), '[]'::jsonb),
    'checklist', coalesce((select jsonb_agg(to_jsonb(k)) from eventos.checklist k), '[]'::jsonb),
    'contatos', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em) from eventos.contatos t), '[]'::jsonb),
    'achados', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.achado_em desc)
      from (
        select a.id, a.url, a.titulo, a.fonte, a.categoria, a.uf, a.cidade, a.data_inicio, a.data_fim, a.publicado_em, a.recorrencia, a.pontos, a.achado_em
        from eventos.achados a
        where not exists (select 1 from eventos.achados_ocultos o where o.achado_id = a.id and o.user_id = (select auth.uid()))
          and (a.data_inicio is null or coalesce(a.data_fim, a.data_inicio) >= (now() at time zone 'America/Sao_Paulo')::date)
          and a.achado_em > now() - interval '120 days'
        order by a.achado_em desc
        limit 150
      ) r), '[]'::jsonb),
    'busca', (
      select jsonb_build_object(
        'quando', max(u.quando), 'fontes_ok', coalesce(sum(u.fontes_ok), 0), 'fontes_falha', coalesce(sum(u.fontes_falha), 0),
        'eventos_novos', coalesce(sum(u.eventos_novos), 0), 'achados_novos', coalesce(sum(u.achados_novos), 0))
      from (
        select distinct on (e.grupo) e.* from eventos.execucoes e
        where e.quando > now() - interval '36 hours'
        order by e.grupo, e.quando desc
      ) u)
  )
$$;
