-- Live updates: hikers watch their permit and clearances move; operators watch
-- bookings land. Realtime applies each table's RLS policies to every subscriber,
-- so nobody receives rows they couldn't select.

alter publication supabase_realtime
  add table public.bookings, public.permits, public.permit_events, public.clearances;
