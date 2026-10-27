-- Push notifications. The app registers each phone's Expo push token here; every
-- notification is then pushed to the phones of its recipient by the
-- send-push-notifications Edge Function, which pg_cron calls each minute while pushes wait.
-- The notification itself stays in the app and, as before, may also be emailed.

create table public.push_tokens (
  token text primary key
    check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create trigger push_tokens_updated_at before update on public.push_tokens
  for each row execute function public.set_updated_at();

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select on public.push_tokens to authenticated;
create policy "Users see their own phones" on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));

-- Registers this phone for the signed-in user. A phone that someone else signed in on
-- before moves to the new account, so a shared phone never gets the last person's pushes.
create function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, v_user, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform;
end;
$$;

-- Stops pushes to this phone (signing out, or switching them off).
create function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid());
$$;

-- ── The push queue ──────────────────────────────────────────────────────────

alter table public.notifications
  add column push_status text not null default 'pending'
    check (push_status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  add column pushed_at timestamptz;

-- What was there before pushes existed stays unpushed.
update public.notifications set push_status = 'skipped';

create index notifications_push_idx on public.notifications (created_at)
  where push_status in ('pending', 'sending');

-- Recipients with no phone registered skip the queue.
create function public.set_push_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.push_status := case
    when exists (select 1 from public.push_tokens t where t.user_id = new.user_id) then 'pending'
    else 'skipped'
  end;
  return new;
end;
$$;

create trigger notifications_push_status before insert on public.notifications
  for each row execute function public.set_push_status();

-- The Edge Function claims a batch, with each recipient's phones.
create function public.claim_notification_pushes(p_limit integer default 100)
returns table (id uuid, title text, body text, link text, tokens text[])
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.notifications n
       set push_status = 'sending'
     where n.id in (
       select q.id from public.notifications q
        where q.push_status = 'pending'
        order by q.created_at
        limit p_limit
        for update skip locked
     )
    returning n.id, n.user_id, n.title, n.body, n.link
  )
  select c.id, c.title, c.body, c.link,
         coalesce(array(select t.token from public.push_tokens t where t.user_id = c.user_id), '{}')
    from claimed c;
$$;

-- And reports back. Phones Expo says are gone (the app was deleted) are forgotten.
create function public.finish_notification_pushes(
  p_sent uuid[], p_failed uuid[] default '{}', p_dead_tokens text[] default '{}'
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set push_status = 'sent', pushed_at = now() where id = any (p_sent);
  update public.notifications set push_status = 'failed' where id = any (p_failed);
  delete from public.push_tokens where token = any (p_dead_tokens);
$$;

-- pg_cron runs this every minute. It only calls the Edge Function when a push is waiting
-- and the function's URL and the project key are in Vault:
--
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push-notifications', 'notification_pushes_url');
--
-- (service_role_key is the same secret the email sender and the medical file purge use.)
create function public.request_notification_pushes()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  -- A push that waited 30 minutes is dropped: the app still shows the notification.
  update public.notifications
     set push_status = 'skipped'
   where push_status in ('pending', 'sending') and created_at < now() - interval '30 minutes';

  if not exists (select 1 from public.notifications where push_status = 'pending') then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notification_pushes_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    return null;
  end if;

  return net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

select cron.schedule('send-push-notifications', '* * * * *', $$select public.request_notification_pushes()$$);

-- ── Function privileges ─────────────────────────────────────────────────────

revoke execute on function
  public.register_push_token(text, text),
  public.unregister_push_token(text),
  public.set_push_status(),
  public.claim_notification_pushes(integer),
  public.finish_notification_pushes(uuid[], uuid[], text[]),
  public.request_notification_pushes()
from public, anon, authenticated;

grant execute on function public.register_push_token(text, text), public.unregister_push_token(text)
  to authenticated;
grant execute on function
  public.claim_notification_pushes(integer),
  public.finish_notification_pushes(uuid[], uuid[], text[])
to service_role;
