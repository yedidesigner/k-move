-- Install only in the explicitly approved database. Supabase Cron, pg_net
-- and Vault must be enabled by the project owner. No keys belong in this file.
DO $$
BEGIN
 IF (SELECT count(DISTINCT name) FROM vault.decrypted_secrets WHERE name IN ('tutor_worker_endpoint','tutor_worker_secret'))<>2 THEN
   RAISE EXCEPTION 'Set tutor_worker_endpoint and tutor_worker_secret in Vault first';
 END IF;
END $$;
SELECT cron.schedule('kmove-tutor-google', '* * * * *', $job$
 SELECT net.http_post(
   url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='tutor_worker_endpoint'),
   headers := jsonb_build_object('Content-Type','application/json','Authorization',
     'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='tutor_worker_secret')),
   body := '{}'::jsonb, timeout_milliseconds := 55000);
$job$);
