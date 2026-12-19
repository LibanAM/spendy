-- Run the bank sync every 4 hours. Before applying, store two secrets in the
-- Vault (Dashboard → Project Settings → Vault, or SQL below):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<a long random string>', 'sync_secret');
-- and set the same SYNC_SECRET on the Edge Function:
--   supabase secrets set SYNC_SECRET=<the same long random string>

select cron.schedule(
  'bank-sync-every-4h',
  '0 */4 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')
    ),
    body := '{"source":"cron"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
