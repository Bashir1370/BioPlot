-- Optional, idempotent repair for blog-cover uploads if the BioPlot
-- foundation bucket/policies have not yet been provisioned in this project.
-- This never touches private customer/order uploads or published blog records.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('public-assets','public-assets',true,8388608,ARRAY['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;

-- A private pre-existing bucket should never be silently made public.
do $check$
begin
 if exists(select 1 from storage.buckets where id='public-assets' and public is distinct from true) then
  raise exception 'public-assets bucket exists but is private. Inspect its contents and intended access before changing it.';
 end if;
end $check$;

drop policy if exists blog_cover_public_read on storage.objects;
create policy blog_cover_public_read on storage.objects
 for select to anon,authenticated
 using (bucket_id='public-assets' and name like 'blog/%');

drop policy if exists blog_cover_admin_insert on storage.objects;
create policy blog_cover_admin_insert on storage.objects
 for insert to authenticated
 with check (
   bucket_id='public-assets'
   and name ~ '^blog/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
   and public.is_bioplot_admin()
 );

commit;
