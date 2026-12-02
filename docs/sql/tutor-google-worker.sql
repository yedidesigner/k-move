-- Owner installation only after environment-specific approval. The endpoint in Vault
-- must be the approved HTTPS branch URL ending in /api/tutoring/google/tick.
BEGIN;
DO $$
BEGIN
 IF (SELECT count(DISTINCT name) FROM vault.decrypted_secrets WHERE name IN ('tutor_worker_endpoint','tutor_worker_secret'))<>2 THEN
   RAISE EXCEPTION 'Configure worker endpoint and credential in Vault first';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS private.tutor_worker_runs (
 run_id uuid PRIMARY KEY, request_id bigint NOT NULL, cron_pid integer NOT NULL DEFAULT pg_backend_pid(), submitted_at timestamptz DEFAULT now() NOT NULL
);
REVOKE ALL ON private.tutor_worker_runs FROM PUBLIC, anon, authenticated, service_role;
SELECT cron.schedule('kmove-tutor-google', '* * * * *', $job$
 WITH run AS MATERIALIZED (SELECT gen_random_uuid() AS id)
 INSERT INTO private.tutor_worker_runs(run_id,request_id)
 SELECT id,net.http_post(
   url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='tutor_worker_endpoint'),
   headers := jsonb_build_object('Content-Type','application/json','X-Tutor-Run-Id',id::text,'Authorization',
     'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='tutor_worker_secret')),
   body := '{}'::jsonb, timeout_milliseconds := 55000) FROM run;
$job$);
COMMIT;
