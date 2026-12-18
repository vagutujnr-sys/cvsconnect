drop function if exists public.verify_veterinarian(text);

create function public.verify_veterinarian(p_query text)
returns table (
  id uuid,
  full_name text,
  registration_number text,
  membership_status text,
  subscription_status text,
  photo_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    m.full_name,
    m.registration_number,
    m.membership_status::text,
    m.subscription_status::text,
    case
      when exists (
        select 1
        from storage.objects so
        where so.bucket_id = 'vet-profile-photos'
          and so.name = m.id::text || '/profile/photo.jpg'
      ) then m.id::text || '/profile/photo.jpg'
      else null
    end
  from public.members m
  where m.membership_status = 'active'
    and m.subscription_status = 'paid'
    and m.paid_until is not null
    and m.paid_until >= current_date
    and (
      m.full_name ilike '%' || btrim(p_query) || '%'
      or m.registration_number ilike '%' || btrim(p_query) || '%'
      or regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g')
         like '%' || regexp_replace(btrim(p_query), '[^0-9]', '', 'g') || '%'
    )
  order by m.full_name
  limit 20;
$$;

grant execute on function public.verify_veterinarian(text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vet-profile-photos',
  'vet-profile-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists vet_profile_photos_insert_owner on storage.objects;
create policy vet_profile_photos_insert_owner on storage.objects
  for insert to authenticated with check (
    bucket_id = 'vet-profile-photos'
    and (storage.foldername(name))[1] = (select private.current_member_id())::text
  );

drop policy if exists vet_profile_photos_update_owner on storage.objects;
create policy vet_profile_photos_update_owner on storage.objects
  for update to authenticated using (
    bucket_id = 'vet-profile-photos'
    and (storage.foldername(name))[1] = (select private.current_member_id())::text
  ) with check (
    bucket_id = 'vet-profile-photos'
    and (storage.foldername(name))[1] = (select private.current_member_id())::text
  );

drop policy if exists vet_profile_photos_read_public on storage.objects;
create policy vet_profile_photos_read_public on storage.objects
  for select to public using (bucket_id = 'vet-profile-photos');
