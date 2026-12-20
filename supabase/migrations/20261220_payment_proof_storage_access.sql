drop policy if exists member_files_read_owner_or_staff on storage.objects;
create policy member_files_read_owner_or_staff on storage.objects
  for select to authenticated using (
    bucket_id = 'member-files' and (
      (storage.foldername(name))[1] = (select private.current_member_id())::text
      or (select private.can_manage_members())
      or (
        (select private.can_manage_payments())
        and (storage.foldername(name))[2] = 'payments'
      )
    )
  );

drop policy if exists member_files_insert_owner_or_staff on storage.objects;
create policy member_files_insert_owner_or_staff on storage.objects
  for insert to authenticated with check (
    bucket_id = 'member-files' and (
      (storage.foldername(name))[1] = (select private.current_member_id())::text
      or (select private.can_manage_members())
      or (
        (select private.can_manage_payments())
        and (storage.foldername(name))[2] = 'payments'
      )
    )
  );

drop policy if exists member_files_update_owner_or_staff on storage.objects;
create policy member_files_update_owner_or_staff on storage.objects
  for update to authenticated using (
    bucket_id = 'member-files' and (
      (storage.foldername(name))[1] = (select private.current_member_id())::text
      or (select private.can_manage_members())
      or (
        (select private.can_manage_payments())
        and (storage.foldername(name))[2] = 'payments'
      )
    )
  ) with check (
    bucket_id = 'member-files' and (
      (storage.foldername(name))[1] = (select private.current_member_id())::text
      or (select private.can_manage_members())
      or (
        (select private.can_manage_payments())
        and (storage.foldername(name))[2] = 'payments'
      )
    )
  );

drop policy if exists member_files_delete_owner_or_staff on storage.objects;
create policy member_files_delete_owner_or_staff on storage.objects
  for delete to authenticated using (
    bucket_id = 'member-files' and (
      (storage.foldername(name))[1] = (select private.current_member_id())::text
      or (select private.can_manage_members())
      or (
        (select private.can_manage_payments())
        and (storage.foldername(name))[2] = 'payments'
      )
    )
  );
