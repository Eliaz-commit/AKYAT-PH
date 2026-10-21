-- Which tables stream changes over Realtime. Sensitive tables (participants,
-- payments) stay off the publication; screens refetch them instead. Notifications
-- stream so the bell updates live.

begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select set_eq(
  $$select tablename::text from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public'$$,
  array['bookings', 'clearances', 'notifications', 'permit_events', 'permits'],
  'Realtime publishes bookings, permits, permit history, clearances, and notifications'
);

select is_empty(
  $$select c.relname::text
      from pg_publication_tables pt
      join pg_class c on c.relname = pt.tablename
      join pg_namespace n on n.oid = c.relnamespace and n.nspname = pt.schemaname
     where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public' and not c.relrowsecurity$$,
  'every published table has RLS enabled'
);

select * from finish();
rollback;
