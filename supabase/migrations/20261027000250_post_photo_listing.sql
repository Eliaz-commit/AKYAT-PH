-- Deleting an account empties the hiker's post-photos folder through the Storage API first
-- (SQL can't delete storage files), and listing a folder needs a select policy even in a
-- public bucket. Hikers list only their own folder.

create policy "Hikers list their post photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
