-- Correção: um CHECK que resulta em NULL passa em silêncio. Sem coalesce, evento sem data e sem
-- "sem_data" (ou no Brasil sem UF) entrava no banco. O teste supabase/tests/rls.sql pegou o defeito.
alter table eventos.catalogo drop constraint catalogo_data_ou_espera;
alter table eventos.catalogo drop constraint catalogo_uf_no_brasil;
alter table eventos.catalogo add constraint catalogo_data_ou_espera
  check (data_inicio is not null or coalesce(situacao_manual = 'sem_data', false));
alter table eventos.catalogo add constraint catalogo_uf_no_brasil
  check (pais <> 'BR' or uf is not null or coalesce(situacao_manual = 'sem_data', false));
