begin;

create or replace function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_any_role(array['admin'::public.app_role, 'super_admin'::public.app_role]);
$$;

grant execute on function private.is_admin() to authenticated;

create or replace function public.admin_delete_member(p_member_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Only administrators may delete members';
  end if;

  delete from public.posts where author_member_id = p_member_id;
  delete from public.post_comments where author_member_id = p_member_id;
  delete from public.member_subscriptions where member_id = p_member_id;
  delete from public.payments where member_id = p_member_id;
  delete from public.practices where member_id = p_member_id;
  delete from public.members where id = p_member_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Member not found';
  end if;
end;
$$;

create or replace function public.admin_clear_member_subscriptions(p_member_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Only administrators may delete subscriptions';
  end if;

  update public.members
  set subscription_status = 'outstanding', paid_until = null
  where id = p_member_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Member not found';
  end if;

  delete from public.member_subscriptions where member_id = p_member_id;
end;
$$;

revoke all on function public.admin_delete_member(uuid) from public, anon;
revoke all on function public.admin_clear_member_subscriptions(uuid) from public, anon;
grant execute on function public.admin_delete_member(uuid) to authenticated;
grant execute on function public.admin_clear_member_subscriptions(uuid) to authenticated;

drop policy if exists registration_categories_manage_staff on public.registration_categories;
drop policy if exists registration_categories_insert_staff on public.registration_categories;
drop policy if exists registration_categories_update_staff on public.registration_categories;
drop policy if exists registration_categories_delete_admin on public.registration_categories;
create policy registration_categories_insert_staff on public.registration_categories
  for insert to authenticated with check ((select private.can_manage_members()));
create policy registration_categories_update_staff on public.registration_categories
  for update to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));
create policy registration_categories_delete_admin on public.registration_categories
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists community_categories_manage_staff on public.community_categories;
drop policy if exists community_categories_insert_staff on public.community_categories;
drop policy if exists community_categories_update_staff on public.community_categories;
drop policy if exists community_categories_delete_admin on public.community_categories;
create policy community_categories_insert_staff on public.community_categories
  for insert to authenticated with check ((select private.is_staff()));
create policy community_categories_update_staff on public.community_categories
  for update to authenticated using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy community_categories_delete_admin on public.community_categories
  for delete to authenticated using ((select private.is_admin()));

alter table public.payment_provider_attempts
  alter column payment_id drop not null;
alter table public.payment_provider_attempts
  drop constraint if exists payment_provider_attempts_payment_id_fkey;
alter table public.payment_provider_attempts
  add constraint payment_provider_attempts_payment_id_fkey
  foreign key (payment_id) references public.payments(id) on delete set null;

alter table public.notification_deliveries
  drop constraint if exists notification_deliveries_campaign_id_fkey,
  drop constraint if exists notification_deliveries_member_id_fkey;
alter table public.notification_deliveries
  add constraint notification_deliveries_campaign_id_fkey
    foreign key (campaign_id) references public.notification_campaigns(id) on delete set null,
  add constraint notification_deliveries_member_id_fkey
    foreign key (member_id) references public.members(id) on delete set null;

alter table public.payment_sms_notifications
  add column if not exists id uuid;
update public.payment_sms_notifications set id = gen_random_uuid() where id is null;
alter table public.payment_sms_notifications
  alter column id set default gen_random_uuid(),
  alter column id set not null;
alter table public.payment_sms_notifications
  drop constraint if exists payment_sms_notifications_pkey,
  drop constraint if exists payment_sms_notifications_payment_id_fkey;
alter table public.payment_sms_notifications
  alter column payment_id drop not null;
alter table public.payment_sms_notifications
  add constraint payment_sms_notifications_pkey primary key (id),
  add constraint payment_sms_notifications_payment_id_fkey
    foreign key (payment_id) references public.payments(id) on delete set null;
create unique index if not exists payment_sms_notifications_payment_id_unique
  on public.payment_sms_notifications (payment_id);

alter table public.payment_email_notifications
  add column if not exists id uuid;
update public.payment_email_notifications set id = gen_random_uuid() where id is null;
alter table public.payment_email_notifications
  alter column id set default gen_random_uuid(),
  alter column id set not null;
alter table public.payment_email_notifications
  drop constraint if exists payment_email_notifications_pkey,
  drop constraint if exists payment_email_notifications_payment_id_fkey;
alter table public.payment_email_notifications
  alter column payment_id drop not null;
alter table public.payment_email_notifications
  add constraint payment_email_notifications_pkey primary key (id),
  add constraint payment_email_notifications_payment_id_fkey
    foreign key (payment_id) references public.payments(id) on delete set null;
create unique index if not exists payment_email_notifications_payment_id_unique
  on public.payment_email_notifications (payment_id);

alter table public.community_comment_email_notifications
  add column if not exists id uuid;
update public.community_comment_email_notifications set id = gen_random_uuid() where id is null;
alter table public.community_comment_email_notifications
  alter column id set default gen_random_uuid(),
  alter column id set not null;
alter table public.community_comment_email_notifications
  drop constraint if exists community_comment_email_notifications_pkey,
  drop constraint if exists community_comment_email_notifications_comment_id_fkey;
alter table public.community_comment_email_notifications
  alter column comment_id drop not null;
alter table public.community_comment_email_notifications
  add constraint community_comment_email_notifications_pkey primary key (id),
  add constraint community_comment_email_notifications_comment_id_fkey
    foreign key (comment_id) references public.post_comments(id) on delete set null;
create unique index if not exists community_comment_email_notifications_comment_id_unique
  on public.community_comment_email_notifications (comment_id);

drop policy if exists members_delete_staff on public.members;
drop policy if exists members_delete_admin on public.members;
create policy members_delete_admin on public.members
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists payments_manage_finance on public.payments;
drop policy if exists payments_insert_finance on public.payments;
drop policy if exists payments_update_finance on public.payments;
create policy payments_insert_finance on public.payments
  for insert to authenticated with check ((select private.can_manage_payments()));
create policy payments_update_finance on public.payments
  for update to authenticated using ((select private.can_manage_payments()))
  with check ((select private.can_manage_payments()));
drop policy if exists payments_delete_admin on public.payments;
create policy payments_delete_admin on public.payments
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists practices_delete_staff on public.practices;
drop policy if exists practices_delete_admin on public.practices;
create policy practices_delete_admin on public.practices
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists posts_delete_moderator on public.posts;
drop policy if exists posts_delete_admin on public.posts;
create policy posts_delete_admin on public.posts
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists payment_products_manage_staff on public.payment_products;
drop policy if exists payment_products_insert_staff on public.payment_products;
drop policy if exists payment_products_update_staff on public.payment_products;
create policy payment_products_insert_staff on public.payment_products
  for insert to authenticated with check ((select private.is_staff()));
create policy payment_products_update_staff on public.payment_products
  for update to authenticated using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy payment_products_delete_admin on public.payment_products
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists gazettes_manage_staff on public.gazettes;
drop policy if exists gazettes_insert_staff on public.gazettes;
drop policy if exists gazettes_update_staff on public.gazettes;
drop policy if exists gazettes_delete_admin on public.gazettes;
create policy gazettes_insert_staff on public.gazettes
  for insert to authenticated with check ((select private.can_manage_members()));
create policy gazettes_update_staff on public.gazettes
  for update to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));
create policy gazettes_delete_admin on public.gazettes
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists gazette_entries_manage_staff on public.gazette_entries;
drop policy if exists gazette_entries_insert_staff on public.gazette_entries;
drop policy if exists gazette_entries_update_staff on public.gazette_entries;
drop policy if exists gazette_entries_delete_admin on public.gazette_entries;
create policy gazette_entries_insert_staff on public.gazette_entries
  for insert to authenticated with check ((select private.can_manage_members()));
create policy gazette_entries_update_staff on public.gazette_entries
  for update to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));
create policy gazette_entries_delete_admin on public.gazette_entries
  for delete to authenticated using ((select private.is_admin()));
grant delete on public.gazettes, public.gazette_entries to authenticated;

grant delete on public.notification_campaigns to authenticated;
drop policy if exists notification_campaigns_delete_admin on public.notification_campaigns;
create policy notification_campaigns_delete_admin on public.notification_campaigns
  for delete to authenticated using ((select private.is_admin()));

drop policy if exists community_post_images_delete_admin on storage.objects;
create policy community_post_images_delete_admin on storage.objects
  for delete to authenticated using (
    bucket_id = 'community-posts' and (select private.is_admin())
  );

commit;
