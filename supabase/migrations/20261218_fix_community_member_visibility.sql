drop policy if exists members_read_verified_community on public.members;
create policy members_read_verified_community on public.members
  for select to authenticated using (
    membership_status = 'active'
    and subscription_status = 'paid'
  );

drop policy if exists member_profile_photos_read_verified on storage.objects;
create policy member_profile_photos_read_verified on storage.objects
  for select to authenticated using (
    bucket_id = 'member-files'
    and name like '%/profile/photo.jpg'
    and exists (
      select 1
      from public.members m
      where m.id::text = (storage.foldername(name))[1]
        and m.membership_status = 'active'
        and m.subscription_status = 'paid'
    )
  );
