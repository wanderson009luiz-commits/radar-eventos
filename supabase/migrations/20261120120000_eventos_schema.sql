-- Radar de Eventos: área separada do banco (schema "eventos").
-- Não toca em nenhuma tabela do Aporte+ (public) nem do Radar ML (radar).
-- Nada aqui é acessível pela API pública: só a função "eventos" (conexão direta do servidor)
-- lê e escreve, sempre com o papel "authenticated" e o id do usuário, para o RLS valer lá dentro.

create schema if not exists eventos;
revoke all on schema eventos from public, anon;
grant usage on schema eventos to authenticated;

-- Catálogo de eventos, encontros e palestras (só carros).
create table eventos.catalogo (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nome text not null check (char_length(nome) between 3 and 160),
  categoria text not null check (categoria in ('evento', 'encontro', 'palestra')),
  tags text[] not null default '{}',
  edicao text check (char_length(edicao) <= 40),
  destaque boolean not null default false,
  data_inicio date,
  data_fim date,
  hora_inicio time,
  hora_fim time,
  obs_horario text check (char_length(obs_horario) <= 80),
  fuso text not null default 'America/Sao_Paulo',
  pais text not null default 'BR' check (pais ~ '^[A-Z]{2}$'),
  uf text check (uf ~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$'),
  cidade text check (char_length(cidade) <= 80),
  cidade_ibge integer check (cidade_ibge between 1000000 and 5999999),
  local_endereco text check (char_length(local_endereco) <= 200),
  preco_texto text check (char_length(preco_texto) <= 120),
  gratuito boolean,
  link_oficial text check (link_oficial ~ '^https://'),
  link_ingresso text check (link_ingresso ~ '^https://'),
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  telefone text check (char_length(telefone) <= 30),
  data_confirmada boolean not null default false,
  confirmada_fonte text check (char_length(confirmada_fonte) <= 80),
  confirmada_em date,
  fontes_divergem boolean not null default false,
  situacao_manual text check (situacao_manual in ('cancelado', 'adiado', 'sem_data')),
  mes_costuma smallint check (mes_costuma between 1 and 12),
  monitorar_url text check (monitorar_url ~ '^https://'),
  nota_catalogo text check (char_length(nota_catalogo) <= 500),
  origem text not null default 'manual' check (origem in ('manual', 'coleta')),
  revisao_estado text not null default 'aprovado' check (revisao_estado in ('aprovado', 'para_revisar')),
  checado_em date,
  dedupe_chave text,
  seq integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  arquivado_em timestamptz,
  constraint catalogo_datas_ordem check (data_fim is null or data_inicio is null or data_fim >= data_inicio),
  constraint catalogo_data_ou_espera check (data_inicio is not null or situacao_manual = 'sem_data'),
  constraint catalogo_uf_no_brasil check (pais <> 'BR' or uf is not null or situacao_manual = 'sem_data')
);
create index catalogo_data_idx on eventos.catalogo (data_inicio) where arquivado_em is null;
create index catalogo_uf_idx on eventos.catalogo (uf);
create unique index catalogo_dedupe_idx on eventos.catalogo (dedupe_chave)
  where dedupe_chave is not null and arquivado_em is null;

-- Fontes de cada evento (oficial, ingresso, matéria, outra), cada uma com a data da última checagem.
create table eventos.fontes_item (
  id bigserial primary key,
  evento_id uuid not null references eventos.catalogo (id) on delete cascade,
  rotulo text not null check (rotulo in ('oficial', 'ingresso', 'materia', 'outra')),
  url text not null check (url ~ '^https://'),
  checado_em date
);
create index fontes_item_evento_idx on eventos.fontes_item (evento_id);

-- Histórico de mudanças (base do aviso "data mudou").
create table eventos.historico (
  id bigserial primary key,
  evento_id uuid not null references eventos.catalogo (id) on delete cascade,
  quando timestamptz not null default now(),
  campo text not null,
  antes text,
  depois text,
  origem text not null default 'manual' check (origem in ('manual', 'coleta')),
  fonte text
);
create index historico_evento_idx on eventos.historico (evento_id, quando desc);

-- Acompanhamento pessoal: marca, nota e anotações de cada usuário em cada evento.
create table eventos.marcas (
  user_id uuid not null references auth.users (id) on delete cascade,
  evento_id uuid not null references eventos.catalogo (id) on delete cascade,
  marca text check (marca in ('quero_ir', 'fui', 'descartei')),
  marcado_em timestamptz,
  nota smallint check (nota between 1 and 5),
  nota_texto text check (char_length(nota_texto) <= 500),
  anotacoes text check (char_length(anotacoes) <= 5000),
  agenda_pedida_em timestamptz,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, evento_id)
);

create table eventos.checklist (
  user_id uuid not null references auth.users (id) on delete cascade,
  evento_id uuid not null references eventos.catalogo (id) on delete cascade,
  item text not null check (item in ('video', 'story', 'reel', 'destaque', 'tiktok', 'youtube')),
  feito boolean not null default false,
  feito_em timestamptz,
  link text check (link ~ '^https://'),
  primary key (user_id, evento_id, item)
);

create table eventos.contatos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  evento_id uuid references eventos.catalogo (id) on delete set null,
  nome text not null check (char_length(nome) between 1 and 120),
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  telefone text check (char_length(telefone) <= 30),
  empresa_clube text check (char_length(empresa_clube) <= 120),
  anotacao text check (char_length(anotacao) <= 1000),
  falar_de_novo_em date,
  criado_em timestamptz not null default now()
);
create index contatos_user_idx on eventos.contatos (user_id);

-- Administradores (quem edita o catálogo) e configuração interna (1 linha).
create table eventos.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
create table eventos.config (
  id int primary key default 1 check (id = 1),
  cron_key text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  criado_em timestamptz not null default now()
);
insert into eventos.config default values;

-- Quem é administrador? (security definer: o usuário comum não lê a tabela admins.)
create function eventos.eh_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from eventos.admins where user_id = (select auth.uid())) $$;
revoke all on function eventos.eh_admin() from public, anon;
grant execute on function eventos.eh_admin() to authenticated;

-- RLS ligado em tudo.
alter table eventos.catalogo enable row level security;
alter table eventos.fontes_item enable row level security;
alter table eventos.historico enable row level security;
alter table eventos.marcas enable row level security;
alter table eventos.checklist enable row level security;
alter table eventos.contatos enable row level security;
alter table eventos.admins enable row level security;
alter table eventos.config enable row level security;

-- Catálogo: todo usuário logado lê o que está aprovado e não arquivado; o admin lê tudo e é o único que escreve.
create policy catalogo_leitura on eventos.catalogo for select to authenticated
  using (revisao_estado = 'aprovado' and arquivado_em is null);
create policy catalogo_leitura_admin on eventos.catalogo for select to authenticated
  using (eventos.eh_admin());
create policy catalogo_insere_admin on eventos.catalogo for insert to authenticated
  with check (eventos.eh_admin());
create policy catalogo_atualiza_admin on eventos.catalogo for update to authenticated
  using (eventos.eh_admin()) with check (eventos.eh_admin());
create policy catalogo_apaga_admin on eventos.catalogo for delete to authenticated
  using (eventos.eh_admin());

create policy fontes_leitura on eventos.fontes_item for select to authenticated
  using (exists (select 1 from eventos.catalogo c where c.id = evento_id));
create policy fontes_escreve_admin on eventos.fontes_item for all to authenticated
  using (eventos.eh_admin()) with check (eventos.eh_admin());

-- Dados pessoais: cada usuário só enxerga e grava o que é dele.
create policy marcas_do_dono on eventos.marcas for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy checklist_do_dono on eventos.checklist for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy contatos_do_dono on eventos.contatos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Grants mínimos. historico, admins e config ficam sem grants: só a função do servidor (dono do banco) mexe.
revoke all on all tables in schema eventos from public, anon, authenticated;
revoke all on all sequences in schema eventos from public, anon, authenticated;
grant select, insert, update, delete on eventos.catalogo, eventos.fontes_item to authenticated;
grant select, insert, update, delete on eventos.marcas, eventos.checklist, eventos.contatos to authenticated;
grant usage, select on sequence eventos.fontes_item_id_seq to authenticated;

-- Tudo que a tela precisa, num pedido só (security invoker: o RLS vale).
create function eventos.dados_do_usuario() returns jsonb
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
    'contatos', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em) from eventos.contatos t), '[]'::jsonb)
  )
$$;
revoke all on function eventos.dados_do_usuario() from public, anon;
grant execute on function eventos.dados_do_usuario() to authenticated;
