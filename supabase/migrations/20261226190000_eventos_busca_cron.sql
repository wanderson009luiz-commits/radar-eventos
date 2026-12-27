-- Busca automática: um pedido por grupo, em minutos diferentes (cada um cabe nos 120 s do pg_cron).
-- O grupo 'agenda' continua no agendamento que já existe (9h UTC = 6h de Recife).
select cron.schedule(nome, horario, format(
  $comando$
  select net.http_post(
    url := 'https://vldiylyynkgprpfxyyej.supabase.co/functions/v1/eventos-coleta',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from eventos.config where id = 1)),
    body := %L::jsonb,
    timeout_milliseconds := 120000)
  $comando$, jsonb_build_object('grupo', grupo)::text))
from (values
  ('eventos-coleta-calendario', '4 9 * * *', 'calendario'),
  ('eventos-coleta-noticias', '8 9 * * *', 'noticias'),
  ('eventos-coleta-busca', '12 9 * * *', 'busca')
) as tarefas (nome, horario, grupo);
