-- Teste do schema "eventos": RLS, constraints e dados_do_usuario().
-- Roda numa transação e desfaz tudo no fim. Resultado esperado: uma linha 'rls ok'.
-- Qualquer asserção que falhar interrompe o script com erro.
begin;

insert into auth.users (id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'teste-a@exemplo.invalid'),
  ('00000000-0000-0000-0000-0000000000b1', 'authenticated', 'authenticated', 'teste-b@exemplo.invalid'),
  ('00000000-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', 'teste-c@exemplo.invalid');

insert into eventos.admins (user_id) values ('00000000-0000-0000-0000-0000000000c1');

insert into eventos.catalogo (id, slug, nome, categoria, data_inicio, data_fim, uf, cidade, revisao_estado, arquivado_em) values
  ('10000000-0000-0000-0000-000000000001', 'teste-ok', 'Teste aprovado', 'evento', '2026-12-10', '2026-12-11', 'PE', 'Recife', 'aprovado', null),
  ('10000000-0000-0000-0000-000000000002', 'teste-arquivado', 'Teste arquivado', 'evento', '2026-12-12', null, 'PE', 'Recife', 'aprovado', now()),
  ('10000000-0000-0000-0000-000000000003', 'teste-revisar', 'Teste para revisar', 'encontro', '2026-12-13', null, 'PE', 'Recife', 'para_revisar', null);

insert into eventos.fontes_item (evento_id, rotulo, url) values
  ('10000000-0000-0000-0000-000000000001', 'oficial', 'https://exemplo.com/ok'),
  ('10000000-0000-0000-0000-000000000002', 'oficial', 'https://exemplo.com/arquivado');

insert into eventos.marcas (user_id, evento_id, marca) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 'quero_ir'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', 'fui');

insert into eventos.checklist (user_id, evento_id, item, feito) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 'video', true),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', 'reel', true);

insert into eventos.contatos (user_id, evento_id, nome) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 'Contato do A'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', 'Contato do B');

insert into eventos.historico (evento_id, campo, antes, depois) values
  ('10000000-0000-0000-0000-000000000001', 'data_inicio', '2026-12-09', '2026-12-10');

-- Achados da busca automática: um sem data, um que já passou e um futuro. B ocultou o sem data.
insert into eventos.achados (id, url, titulo, fonte, motor, categoria, uf, data_inicio) values
  ('20000000-0000-0000-0000-000000000001', 'https://exemplo.com/achado-sem-data', 'Teste achado sem data', 'exemplo.com', 'teste', 'encontro', 'PE', null),
  ('20000000-0000-0000-0000-000000000002', 'https://exemplo.com/achado-passado', 'Teste achado passado', 'exemplo.com', 'teste', 'encontro', 'PE', '2020-01-01'),
  ('20000000-0000-0000-0000-000000000003', 'https://exemplo.com/achado-futuro', 'Teste achado futuro', 'exemplo.com', 'teste', 'evento', 'BA', '2099-01-01');
insert into eventos.achados_ocultos (user_id, achado_id) values
  ('00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001');
insert into eventos.execucoes (grupo, fontes_ok, achados_novos) values ('teste', 2, 3);

-- 1) anon não entra no schema.
do $$
declare negado boolean := false;
begin
  set local role anon;
  begin
    perform 1 from eventos.catalogo limit 1;
  exception when insufficient_privilege then negado := true;
  end;
  reset role;
  assert negado, 'anon não deveria ler eventos.catalogo';
end $$;

-- 2) usuário comum (A).
do $$
declare
  n int;
  negado boolean;
  t text;
  d jsonb;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from eventos.catalogo where slug like 'teste-%';
  assert n = 1, format('A deveria ver só o aprovado e não arquivado (viu %s)', n);

  select count(*) into n from eventos.fontes_item where url like 'https://exemplo.com/%';
  assert n = 1, format('A deveria ver só a fonte do evento visível (viu %s)', n);

  negado := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf) values ('teste-intruso', 'Intruso', 'evento', '2026-12-20', 'PE');
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria inserir no catálogo';

  update eventos.catalogo set nome = 'Hackeado' where slug = 'teste-ok';
  get diagnostics n = row_count;
  assert n = 0, 'A não deveria atualizar o catálogo';

  delete from eventos.catalogo where slug = 'teste-ok';
  get diagnostics n = row_count;
  assert n = 0, 'A não deveria apagar do catálogo';

  select count(*) into n from eventos.marcas;
  assert n = 1, format('A deveria ver só a própria marca (viu %s)', n);
  select count(*) into n from eventos.checklist;
  assert n = 1, format('A deveria ver só o próprio checklist (viu %s)', n);
  select count(*) into n from eventos.contatos;
  assert n = 1, format('A deveria ver só os próprios contatos (viu %s)', n);

  negado := false;
  begin
    insert into eventos.marcas (user_id, evento_id, marca) values
      ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000003', 'fui');
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria gravar marca com o user_id de B';

  foreach t in array array['admins', 'config', 'historico'] loop
    negado := false;
    begin
      execute format('select 1 from eventos.%I limit 1', t);
    exception when insufficient_privilege then negado := true;
    end;
    assert negado, format('A não deveria ler eventos.%s', t);
  end loop;

  d := eventos.dados_do_usuario();
  assert (d ->> 'admin')::boolean = false, 'A não é admin';
  assert (select count(*) from jsonb_array_elements(d -> 'catalogo') e where e ->> 'slug' like 'teste-%') = 1,
    'dados_do_usuario de A deveria ter só o evento aprovado';
  assert (select jsonb_array_length(e -> 'fontes') from jsonb_array_elements(d -> 'catalogo') e where e ->> 'slug' = 'teste-ok') = 1,
    'o evento aprovado deveria trazer 1 fonte';
  assert jsonb_array_length(d -> 'marcas') = 1, 'dados_do_usuario de A deveria ter só a marca dele';
  assert jsonb_array_length(d -> 'checklist') = 1, 'dados_do_usuario de A deveria ter só o checklist dele';
  assert jsonb_array_length(d -> 'contatos') = 1, 'dados_do_usuario de A deveria ter só os contatos dele';
  reset role;
end $$;

-- 3) administrador (C).
do $$
declare
  n int;
  negado boolean;
  t text;
  d jsonb;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from eventos.catalogo where slug like 'teste-%';
  assert n = 3, format('admin deveria ver os 3, inclusive arquivado e para revisar (viu %s)', n);

  insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf) values ('teste-admin', 'Criado pelo admin', 'evento', '2026-12-21', 'PE');
  update eventos.catalogo set nome = 'Editado pelo admin' where slug = 'teste-admin';
  get diagnostics n = row_count;
  assert n = 1, 'admin deveria atualizar o catálogo';
  delete from eventos.catalogo where slug = 'teste-admin';
  get diagnostics n = row_count;
  assert n = 1, 'admin deveria apagar do catálogo';

  foreach t in array array['admins', 'config', 'historico'] loop
    negado := false;
    begin
      execute format('select 1 from eventos.%I limit 1', t);
    exception when insufficient_privilege then negado := true;
    end;
    assert negado, format('nem o admin deveria ler eventos.%s direto', t);
  end loop;

  d := eventos.dados_do_usuario();
  assert (d ->> 'admin')::boolean = true, 'C é admin';
  assert (select count(*) from jsonb_array_elements(d -> 'catalogo') e where e ->> 'slug' like 'teste-%') = 1,
    'dados_do_usuario só devolve aprovados e não arquivados, até para o admin';
  reset role;
end $$;

-- 4) constraints (como dono do banco).
do $$
declare falhou boolean;
begin
  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, data_fim) values ('t-fim', 'Teste fim', 'evento', '2026-12-10', '2026-12-09');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'data_fim antes do início deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf) values ('t-uf', 'Teste UF', 'evento', '2026-12-10', 'XX');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'UF inválida deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, uf) values ('t-semdata', 'Teste sem data', 'evento', 'PE');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'evento sem data e sem sem_data deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf) values ('t-cat', 'Teste categoria', 'curso', '2026-12-10', 'PE');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'categoria curso deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf) values ('Slug Ruim', 'Teste slug', 'evento', '2026-12-10', 'PE');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'slug inválido deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio, uf, link_oficial) values ('t-link', 'Teste link', 'evento', '2026-12-10', 'PE', 'http://exemplo.com');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'link sem https deveria falhar';

  falhou := false;
  begin
    insert into eventos.catalogo (slug, nome, categoria, data_inicio) values ('t-br-sem-uf', 'Teste BR sem UF', 'evento', '2026-12-10');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'evento no Brasil sem UF deveria falhar';

  falhou := false;
  begin
    insert into eventos.marcas (user_id, evento_id, marca) values
      ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000003', 'talvez');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'marca talvez deveria falhar';

  falhou := false;
  begin
    insert into eventos.marcas (user_id, evento_id, nota) values
      ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000003', 6);
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'nota 6 deveria falhar';

  falhou := false;
  begin
    insert into eventos.checklist (user_id, evento_id, item) values
      ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000003', 'foo');
  exception when check_violation then falhou := true;
  end;
  assert falhou, 'item foo deveria falhar';

  -- casos que devem passar: lista de espera sem data e sem UF; evento no exterior sem UF.
  insert into eventos.catalogo (slug, nome, categoria, situacao_manual) values ('t-espera', 'Teste em espera', 'palestra', 'sem_data');
  insert into eventos.catalogo (slug, nome, categoria, data_inicio, pais, cidade) values ('t-de', 'Teste Stuttgart', 'evento', '2026-12-10', 'DE', 'Stuttgart');
end $$;

-- 5) achados: todo logado lê, ninguém logado grava; o ocultar é de cada um.
do $$
declare
  n int;
  negado boolean;
  d jsonb;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from eventos.achados where url like 'https://exemplo.com/achado-%';
  assert n = 3, format('A deveria ler os 3 achados de teste (viu %s)', n);

  negado := false;
  begin
    insert into eventos.achados (url, titulo, fonte, motor, categoria) values ('https://exemplo.com/intruso', 'Intruso', 'x', 'x', 'evento');
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria inserir achado';

  negado := false;
  begin
    delete from eventos.achados where url = 'https://exemplo.com/achado-futuro';
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria apagar achado';

  negado := false;
  begin
    insert into eventos.execucoes (grupo) values ('intruso');
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria gravar execução';

  d := eventos.dados_do_usuario();
  assert (select count(*) from jsonb_array_elements(d -> 'achados') e where e ->> 'url' like 'https://exemplo.com/achado-%') = 2,
    'A vê o sem data e o futuro; o que já passou não aparece';
  assert (d -> 'busca' ->> 'quando') is not null and (d -> 'busca' ->> 'achados_novos')::int >= 3, 'resumo da última busca';

  insert into eventos.achados_ocultos (user_id, achado_id) values ('00000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000003');
  select count(*) into n from eventos.achados_ocultos;
  assert n = 1, format('A deveria ver só o que ele ocultou (viu %s)', n);
  d := eventos.dados_do_usuario();
  assert (select count(*) from jsonb_array_elements(d -> 'achados') e where e ->> 'url' = 'https://exemplo.com/achado-futuro') = 0,
    'o ocultado por A some para A';
  assert (select count(*) from jsonb_array_elements(d -> 'achados') e where e ->> 'url' = 'https://exemplo.com/achado-sem-data') = 1,
    'o ocultado por B continua para A';

  negado := false;
  begin
    insert into eventos.achados_ocultos (user_id, achado_id) values ('00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000003');
  exception when insufficient_privilege then negado := true;
  end;
  assert negado, 'A não deveria ocultar pelo B';

  delete from eventos.achados_ocultos where achado_id = '20000000-0000-0000-0000-000000000003';
  get diagnostics n = row_count;
  assert n = 1, 'A deveria poder desfazer o que ocultou';
  reset role;
end $$;

rollback;
select 'rls ok' as resultado;
