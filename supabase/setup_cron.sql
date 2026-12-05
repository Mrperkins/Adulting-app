-- Run once in the Supabase SQL editor AFTER the app is deployed to Vercel.
-- Replace the two placeholders. This calls the notification sender every 5 minutes.
-- (Enable the pg_cron and pg_net extensions under Database > Extensions first.)

select vault.create_secret('https://YOUR-APP.vercel.app', 'app_url');
select vault.create_secret('YOUR_CRON_SECRET', 'cron_secret');

select cron.schedule(
  'adulting-os-notify',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/cron/notify',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
