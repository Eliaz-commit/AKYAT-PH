-- Run the purge-medical-files Edge Function daily at 03:00 Manila (19:00 UTC).
-- pg_net posts to it with the project secret key. The function URL and the key live
-- in Vault, never in a migration. Set them once per project in the SQL editor:
--
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/purge-medical-files', 'purge_medical_files_url');
--   select vault.create_secret('<secret key, Project Settings → API Keys>', 'service_role_key');

create extension if not exists pg_net with schema extensions;

-- Queues the request and returns its pg_net id. The response lands in
-- net._http_response; failures show in cron.job_run_details.
create function public.request_medical_purge()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'purge_medical_files_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    raise exception 'Vault secrets purge_medical_files_url and service_role_key must both be set'
      using errcode = 'no_data_found', hint = 'missing_vault_secret';
  end if;

  return net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    -- Edge Functions may run up to 150 seconds; pg_net's default gives up after 5.
    timeout_milliseconds := 150000
  );
end;
$$;

-- Only pg_cron (running as the owner) calls this.
revoke execute on function public.request_medical_purge() from public, anon, authenticated;

select cron.schedule('purge-medical-files', '0 19 * * *', $$select public.request_medical_purge()$$);
