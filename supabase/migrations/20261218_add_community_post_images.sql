alter table public.posts
  add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-posts',
  'community-posts',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists community_post_images_insert on storage.objects;
create policy community_post_images_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'community-posts'
    and (storage.foldername(name))[1] = (select private.current_member_id())::text
  );

drop policy if exists community_post_images_read on storage.objects;
create policy community_post_images_read on storage.objects
  for select to public using (bucket_id = 'community-posts');
