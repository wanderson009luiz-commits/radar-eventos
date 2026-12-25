-- Coleta automática: todo dia às 9h UTC (6h no Recife) o pg_cron chama a função eventos-coleta com a chave guardada.
-- Para desligar: select cron.unschedule('eventos-coleta');
select cron.schedule('eventos-coleta', '0 9 * * *', $job$
  select net.http_post(
    url := 'https://vldiylyynkgprpfxyyej.supabase.co/functions/v1/eventos-coleta',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from eventos.config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$job$);
