-- CVSZ Connect Supabase schema.
-- Run in the Supabase SQL Editor. This script creates application tables,
-- Row Level Security policies, storage policies, and server-side RPC functions.
-- It does not create sample members, payments, posts, or other mock records.
-- Keep Paynow credentials and SUPABASE_SERVICE_ROLE_KEY in server-side secrets.

begin;

create schema if not exists private;

do $$ begin
  create type public.app_role as enum
    ('member', 'registrar', 'finance', 'moderator', 'admin', 'super_admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.membership_status as enum ('active', 'pending', 'suspended', 'lapsed');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.subscription_status as enum
    ('paid', 'outstanding', 'overdue', 'pending_renewal');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.practice_status as enum
    ('pending_review', 'approved', 'requires_information', 'rejected');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.payment_status as enum
    ('pending', 'paid', 'failed', 'cancelled', 'expired', 'refunded');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.payment_purpose as enum
    ('annual_subscription', 'practice_registration', 'cpd', 'other');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.notification_category as enum ('council', 'payments', 'community', 'practices');
exception when duplicate_object then null;
end $$;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'member',
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.registration_categories (
  name text primary key,
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.community_categories (
  name text primary key,
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  registration_number text not null unique,
  email text,
  phone text,
  whatsapp_notifications boolean not null default false,
  province text not null,
  registration_category text not null,
  membership_status public.membership_status not null default 'pending',
  subscription_status public.subscription_status not null default 'outstanding',
  paid_until date,
  registered_on date not null default current_date,
  address text,
  national_id text,
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_registration_number_format
    check (registration_number ~ '^CVSZ/[0-9]{4,6}$')
);

alter table public.members alter column membership_status set default 'pending';
update public.members
set membership_status = 'pending'
where membership_status = 'active'
  and subscription_status != 'paid';

create unique index if not exists members_email_lower_unique
  on public.members (lower(email)) where email is not null;
create unique index if not exists members_phone_digits_unique
  on public.members (regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'))
  where phone is not null;
create index if not exists members_status_idx
  on public.members (membership_status, subscription_status);
create index if not exists members_auth_user_idx
  on public.members (auth_user_id) where auth_user_id is not null;

create sequence if not exists public.member_registration_number_seq
  as bigint minvalue 10000 maxvalue 999999 start with 10000 no cycle;

do $$
declare
  v_max bigint;
  v_last bigint;
  v_called boolean;
begin
  select max(substring(registration_number from '^CVSZ/([0-9]{4,6})$')::bigint)
    into v_max
    from public.members;
  select last_value, is_called into v_last, v_called
    from public.member_registration_number_seq;
  if v_max is not null and v_max >= v_last then
    perform setval('public.member_registration_number_seq', v_max, true);
  elsif not v_called and v_last < 10000 then
    perform setval('public.member_registration_number_seq', 10000, false);
  end if;
end $$;

create table if not exists public.member_qualifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  qualification text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (member_id, qualification)
);
create index if not exists member_qualifications_member_idx
  on public.member_qualifications (member_id, position);

create table if not exists public.payment_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 3 and 100),
  description text not null default '',
  amount numeric(12, 2) not null check (amount > 0),
  active boolean not null default true,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  purpose public.payment_purpose not null default 'annual_subscription',
  description text not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD',
  reference text not null unique,
  provider text not null default 'paynow',
  method text,
  status public.payment_status not null default 'pending',
  provider_reference text,
  proof_path text,
  billing_period_start date,
  billing_period_end date,
  product_id uuid references public.payment_products(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_period_order check (
    billing_period_start is null or billing_period_end is null
    or billing_period_end >= billing_period_start
  )
);
alter table public.payments
  add column if not exists product_id uuid references public.payment_products(id) on delete set null,
  add column if not exists provider_reference text;
create index if not exists payments_member_created_idx
  on public.payments (member_id, created_at desc);
create index if not exists payments_status_created_idx
  on public.payments (status, created_at desc);

create table if not exists public.payment_provider_attempts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  provider text not null check (provider = 'paynow'),
  provider_reference text,
  poll_url text,
  redirect_url text,
  provider_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_attempts_payment_idx
  on public.payment_provider_attempts (payment_id, created_at desc);

create table if not exists public.payment_callback_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider = 'paynow'),
  payment_reference text,
  provider_reference text,
  status text,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
create index if not exists payment_callback_reference_idx
  on public.payment_callback_events (payment_reference, received_at desc);

create table if not exists public.member_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  payment_id uuid unique references public.payments(id) on delete set null,
  period_start date not null,
  period_end date not null,
  amount numeric(12, 2) not null check (amount > 0),
  status public.subscription_status not null default 'outstanding',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint member_subscriptions_period_order check (period_end >= period_start)
);
create index if not exists member_subscriptions_member_idx
  on public.member_subscriptions (member_id, period_end desc);

create table if not exists public.practices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  name text not null,
  address text not null,
  city text not null,
  phone text,
  email text,
  category text not null,
  services text[] not null default '{}',
  status public.practice_status not null default 'pending_review',
  location text,
  review_note text,
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists practices_member_submitted_idx
  on public.practices (member_id, submitted_at desc);
create index if not exists practices_status_idx on public.practices (status);

create table if not exists public.practice_documents (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  content_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_at timestamptz not null default now()
);
create index if not exists practice_documents_practice_idx
  on public.practice_documents (practice_id, uploaded_at);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references auth.users(id) on delete cascade,
  author_member_id uuid references public.members(id) on delete set null,
  category text not null,
  title text not null,
  body text not null,
  image_path text,
  likes_count integer not null default 0 check (likes_count >= 0),
  is_official boolean not null default false,
  is_pinned boolean not null default false,
  is_reported boolean not null default false,
  status text not null default 'published'
    check (status in ('published', 'hidden', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_feed_idx
  on public.posts (is_pinned desc, created_at desc) where status = 'published';

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  author_member_id uuid references public.members(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_created_idx
  on public.post_comments (post_id, created_at);

create table if not exists public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, member_id)
);

create table if not exists public.post_bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, member_id)
);

create table if not exists public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  reporter_member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, reporter_member_id)
);
create index if not exists post_reports_status_idx on public.post_reports (status);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title text not null,
  body text not null,
  category public.notification_category not null default 'council',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_member_created_idx
  on public.notifications (member_id, created_at desc);

create table if not exists public.notification_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  category public.notification_category not null,
  recipient_group text not null check (
    recipient_group in ('all_members', 'active_members', 'outstanding_subscriptions', 'selected_members')
  ),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  whatsapp_requested boolean not null default false,
  sms_requested boolean not null default false,
  email_requested boolean not null default false,
  status text not null default 'sent',
  sent_at timestamptz,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.notification_campaigns
  add column if not exists recipient_count integer not null default 0;
alter table public.notification_campaigns
  add column if not exists status text not null default 'sent';
alter table public.notification_campaigns
  add column if not exists sent_at timestamptz;
alter table public.notification_campaigns
  add column if not exists sms_requested boolean not null default false;
alter table public.notification_campaigns
  add column if not exists email_requested boolean not null default false;

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.notification_campaigns(id) on delete cascade,
  member_id uuid references public.members(id) on delete cascade,
  channel text not null check (channel in ('in_app', 'email', 'whatsapp', 'sms')),
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed', 'skipped')),
  provider_reference text,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.notification_deliveries
  drop constraint if exists notification_deliveries_channel_check;
alter table public.notification_deliveries
  add constraint notification_deliveries_channel_check
  check (channel in ('in_app', 'email', 'whatsapp', 'sms'));
create index if not exists notification_deliveries_campaign_idx
  on public.notification_deliveries (campaign_id, created_at desc);

create table if not exists public.payment_sms_notifications (
  payment_id uuid primary key references public.payments(id) on delete cascade,
  status text not null check (status in ('processing', 'sent', 'failed', 'skipped')),
  provider_reference text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_sms_notifications
  drop constraint if exists payment_sms_notifications_status_check;
alter table public.payment_sms_notifications
  add constraint payment_sms_notifications_status_check
  check (status in ('processing', 'sent', 'failed', 'skipped'));

create table if not exists public.payment_email_notifications (
  payment_id uuid primary key references public.payments(id) on delete cascade,
  status text not null check (status in ('processing', 'sent', 'failed', 'skipped')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_email_notifications
  drop constraint if exists payment_email_notifications_status_check;
alter table public.payment_email_notifications
  add constraint payment_email_notifications_status_check
  check (status in ('processing', 'sent', 'failed', 'skipped'));

create or replace function public.claim_payment_email_notification(p_payment_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the payment service';
  end if;
  insert into public.payment_email_notifications (payment_id, status)
  values (p_payment_id, 'processing')
  on conflict (payment_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return true; end if;
  update public.payment_email_notifications
  set status = 'processing', error_message = null, updated_at = now()
  where payment_id = p_payment_id and status in ('failed', 'skipped');
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

create table if not exists public.community_comment_email_notifications (
  comment_id uuid primary key references public.post_comments(id) on delete cascade,
  status text not null check (status in ('processing', 'sent', 'failed', 'skipped')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.claim_community_comment_email_notification(p_comment_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the email service';
  end if;
  insert into public.community_comment_email_notifications (comment_id, status)
  values (p_comment_id, 'processing')
  on conflict (comment_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return true; end if;
  update public.community_comment_email_notifications
  set status = 'processing', error_message = null, updated_at = now()
  where comment_id = p_comment_id and status = 'failed';
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

create or replace function public.claim_payment_sms_notification(p_payment_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the payment service';
  end if;
  insert into public.payment_sms_notifications (payment_id, status)
  values (p_payment_id, 'processing')
  on conflict (payment_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return true; end if;
  update public.payment_sms_notifications
  set status = 'processing', error_message = null, updated_at = now()
  where payment_id = p_payment_id and status in ('failed', 'skipped');
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  council_name text not null default '',
  council_email text not null default '',
  council_phone text not null default '',
  council_address text not null default '',
  annual_fee numeric(12, 2) not null default 150 check (annual_fee >= 0),
  late_fee numeric(12, 2) not null default 0 check (late_fee >= 0),
  period_start date,
  period_end date,
  grace_period_days integer not null default 0 check (grace_period_days >= 0),
  email_notifications boolean not null default false,
  whatsapp_notifications boolean not null default false,
  reminder_days_before integer not null default 0 check (reminder_days_before >= 0),
  updated_at timestamptz not null default now()
);
alter table public.app_settings alter column annual_fee set default 150;
update public.app_settings set annual_fee = 150 where id = true and annual_fee = 0;
do $$
begin
  insert into public.app_settings (
    id, council_name, council_email, council_phone, council_address,
    annual_fee, late_fee, period_start, period_end, grace_period_days,
    email_notifications, whatsapp_notifications, reminder_days_before
  )
  values (
    true, '', '', '', '', 150, 0,
    make_date(extract(year from current_date)::integer, 1, 1),
    make_date(extract(year from current_date)::integer, 12, 31),
    0, false, false, 0
  )
  on conflict (id) do nothing;
exception
  when check_violation then
    raise notice 'No settings row was created because an existing app_settings constraint rejected the defaults. Configure the Council settings before accepting payments.';
end $$;

create table if not exists public.gazettes (
  id uuid primary key default gen_random_uuid(),
  year integer not null unique check (year between 1900 and 9999),
  status text not null default 'draft' check (status in ('draft', 'published')),
  entry_count integer not null default 0 check (entry_count >= 0),
  published_at timestamptz,
  published_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gazette_entries (
  id uuid primary key default gen_random_uuid(),
  gazette_id uuid not null references public.gazettes(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  full_name text not null,
  registration_number text not null,
  category text not null,
  province text not null,
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  unique (gazette_id, registration_number),
  unique (gazette_id, position)
);
create index if not exists gazette_entries_gazette_position_idx
  on public.gazette_entries (gazette_id, position);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  entity_type text,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_logs add column if not exists table_name text;
alter table public.audit_logs add column if not exists record_id uuid;
alter table public.audit_logs add column if not exists old_data jsonb;
alter table public.audit_logs add column if not exists new_data jsonb;
alter table public.audit_logs add column if not exists entity_type text;
alter table public.audit_logs add column if not exists entity_id text;
alter table public.audit_logs add column if not exists metadata jsonb;
update public.audit_logs
set table_name = coalesce(table_name, 'unknown')
where table_name is null;
alter table public.audit_logs alter column table_name set not null;
update public.audit_logs
set entity_type = coalesce(entity_type, 'unknown')
where entity_type is null;
alter table public.audit_logs alter column entity_type set not null;
update public.audit_logs
set metadata = coalesce(metadata, '{}'::jsonb)
where metadata is null;
alter table public.audit_logs alter column metadata set not null;
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function private.has_any_role(allowed_roles public.app_role[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_profiles p
    where p.id = (select auth.uid()) and p.role = any(allowed_roles)
  );
$$;

create or replace function private.is_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_any_role(array[
    'registrar'::public.app_role, 'finance'::public.app_role,
    'moderator'::public.app_role, 'admin'::public.app_role, 'super_admin'::public.app_role
  ]);
$$;

create or replace function private.can_manage_members()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_any_role(array[
    'registrar'::public.app_role, 'admin'::public.app_role, 'super_admin'::public.app_role
  ]);
$$;

create or replace function private.can_manage_payments()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_any_role(array[
    'finance'::public.app_role, 'registrar'::public.app_role,
    'admin'::public.app_role, 'super_admin'::public.app_role
  ]);
$$;

create or replace function private.can_moderate()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_any_role(array[
    'moderator'::public.app_role, 'registrar'::public.app_role,
    'admin'::public.app_role, 'super_admin'::public.app_role
  ]);
$$;

create or replace function private.current_member_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select m.id from public.members m
  where m.auth_user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, role, display_name)
  values (
    new.id,
    'member'::public.app_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.get_member_login_status(p_phone text)
returns table(member_found boolean, account_linked boolean)
language sql stable security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from public.members m
      where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') =
        regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
    ),
    exists (
      select 1 from public.members m
      where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') =
        regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
        and m.auth_user_id is not null
    );
$$;

create table if not exists public.member_email_otp_challenges (
  id uuid primary key default gen_random_uuid(),
  phone_digits text not null,
  email text not null,
  code_hash text not null,
  delivery_status text not null check (delivery_status in ('processing', 'sent', 'failed')),
  attempt_count integer not null default 0 check (attempt_count between 0 and 5),
  expires_at timestamptz not null,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists member_email_otp_phone_created_idx
  on public.member_email_otp_challenges (phone_digits, created_at desc);
create index if not exists member_email_otp_email_created_idx
  on public.member_email_otp_challenges (email, created_at desc);

create or replace function public.get_member_email_for_otp(p_phone text)
returns table(member_found boolean, contact_email text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the authentication service';
  end if;
  return query
    select
      exists (
        select 1 from public.members m
        where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') =
          regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
      ),
      (
        select nullif(btrim(m.email), '')
        from public.members m
        where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') =
          regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
        order by (m.email is null)
        limit 1
      );
end;
$$;

create or replace function public.verify_member_email_otp(
  p_challenge_id uuid,
  p_phone_digits text,
  p_code_hash text
)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_challenge public.member_email_otp_challenges%rowtype;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the authentication service';
  end if;
  select * into v_challenge
  from public.member_email_otp_challenges
  where id = p_challenge_id and phone_digits = p_phone_digits
  for update;
  if not found or v_challenge.delivery_status <> 'sent'
    or v_challenge.expires_at <= now()
    or v_challenge.consumed_at is not null
    or v_challenge.attempt_count >= 5 then
    return false;
  end if;
  if v_challenge.verified_at is not null then return true; end if;
  if v_challenge.code_hash <> p_code_hash then
    update public.member_email_otp_challenges
    set attempt_count = attempt_count + 1
    where id = p_challenge_id;
    return false;
  end if;
  update public.member_email_otp_challenges
  set verified_at = now()
  where id = p_challenge_id;
  return true;
end;
$$;

drop function if exists public.claim_member_email_otp(uuid, text);
create or replace function public.claim_member_email_otp(
  p_challenge_id uuid,
  p_phone_digits text,
  p_email text default null
)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the authentication service';
  end if;
  update public.member_email_otp_challenges
  set consumed_at = now()
  where id = p_challenge_id
    and phone_digits = p_phone_digits
    and delivery_status = 'sent'
    and verified_at is not null
    and consumed_at is null
    and expires_at > now()
    and (p_email is null or email = lower(btrim(p_email)));
  return found;
end;
$$;

create or replace function public.claim_member_account(p_phone text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  phone_digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  member_id uuid;
begin
  if auth.uid() is null or length(phone_digits) < 7 then
    raise exception 'A valid signed-in member account is required';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) not in (
    phone_digits || '@cvsz.member.invalid',
    'member-' || phone_digits || '@accounts.cvsz.invalid'
  ) then
    raise exception 'The signed-in account does not match this mobile number';
  end if;

  select m.id into member_id
  from public.members m
  where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') = phone_digits
    and (m.auth_user_id is null or m.auth_user_id = auth.uid())
  for update;
  if member_id is null then
    raise exception 'No unlinked member record matches this mobile number';
  end if;

  update public.members set auth_user_id = auth.uid()
  where id = member_id and auth_user_id is null;
  return member_id;
end;
$$;

drop function if exists public.register_pending_member_account(text, text, text, text, text, text);
drop function if exists public.register_pending_member_account(text, text, text, text, text);

create or replace function public.register_member_account(
  p_phone text,
  p_full_name text,
  p_email text,
  p_province text,
  p_registration_category text
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  phone_digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_registration_number text;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_province text := btrim(coalesce(p_province, ''));
  v_registration_category text := btrim(coalesce(p_registration_category, ''));
begin
  if auth.uid() is null or length(phone_digits) < 7 then
    raise exception 'A valid signed-in member account is required';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) not in (
    phone_digits || '@cvsz.member.invalid',
    'member-' || phone_digits || '@accounts.cvsz.invalid'
  ) then
    raise exception 'The signed-in account does not match this mobile number';
  end if;
  if v_full_name = '' or v_province = '' or v_registration_category = '' then
    raise exception 'Name, province, and registration category are required';
  end if;
  if v_email is null
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
    or right(v_email, 8) = '.invalid' then
    raise exception 'A valid contact email address is required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(phone_digits, 0));
  if exists (
    select 1 from public.members m
    where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') = phone_digits
  ) then
    raise exception 'A member record with this mobile number already exists';
  end if;
  if v_email is not null and exists (
    select 1 from public.members m where lower(m.email) = v_email
  ) then
    raise exception 'This email address is already on file';
  end if;
  if not exists (
    select 1 from public.registration_categories c
    where c.name = v_registration_category and c.active
  ) then
    raise exception 'Select an active registration category';
  end if;

  loop
    v_registration_number :=
      'CVSZ/' || pg_catalog.nextval('public.member_registration_number_seq'::regclass)::text;
    exit when not exists (
      select 1 from public.members m where m.registration_number = v_registration_number
    );
  end loop;

  insert into public.members (
    auth_user_id, full_name, registration_number, email, phone, province,
    registration_category, membership_status, subscription_status
  )
  values (
    auth.uid(), v_full_name, v_registration_number, v_email, p_phone, v_province,
    v_registration_category, 'pending', 'outstanding'
  );
  return v_registration_number;
end;
$$;

create or replace function public.protect_member_managed_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.can_manage_members() and (
    new.id is distinct from old.id or
    new.auth_user_id is distinct from old.auth_user_id or
    new.registration_number is distinct from old.registration_number or
    new.registration_category is distinct from old.registration_category or
    new.membership_status is distinct from old.membership_status or
    new.subscription_status is distinct from old.subscription_status or
    new.paid_until is distinct from old.paid_until or
    new.registered_on is distinct from old.registered_on or
    new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only Council staff may change protected member records';
  end if;
  return new;
end;
$$;

create or replace function public.protect_user_profile_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and (
    new.id is distinct from old.id or
    (new.role is distinct from old.role and not private.has_any_role(
      array['admin'::public.app_role, 'super_admin'::public.app_role]
    ))
  ) then
    raise exception 'Only administrators may change account roles';
  end if;
  return new;
end;
$$;

create or replace function public.protect_practice_review_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.can_manage_members() and (
    new.id is distinct from old.id or
    new.member_id is distinct from old.member_id or
    (new.status is distinct from old.status and not (
      old.member_id = private.current_member_id() and new.status = 'pending_review'
    )) or
    new.review_note is distinct from old.review_note or
    new.reviewed_by is distinct from old.reviewed_by or
    new.reviewed_at is distinct from old.reviewed_at or
    new.submitted_at is distinct from old.submitted_at or
    new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only Council staff may change practice review fields';
  end if;
  return new;
end;
$$;

create or replace function public.protect_post_report_review_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.can_moderate() and (
    new.id is distinct from old.id or
    new.post_id is distinct from old.post_id or
    new.reporter_member_id is distinct from old.reporter_member_id or
    new.status is distinct from old.status or
    new.reviewed_by is distinct from old.reviewed_by or
    new.reviewed_at is distinct from old.reviewed_at or
    new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only Council moderators may review reports';
  end if;
  return new;
end;
$$;

create or replace function public.protect_post_moderation_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.can_moderate() and (
    not (
      old.author_member_id = private.current_member_id()
      and old.status = 'published'
      and new.status = 'removed'
      and new.id is not distinct from old.id
      and new.author_user_id is not distinct from old.author_user_id
      and new.author_member_id is not distinct from old.author_member_id
      and new.is_official is not distinct from old.is_official
      and new.is_pinned is not distinct from old.is_pinned
      and new.is_reported is not distinct from old.is_reported
      and new.created_at is not distinct from old.created_at
      and new.title is not distinct from old.title
      and new.body is not distinct from old.body
      and new.category is not distinct from old.category
      and new.likes_count is not distinct from old.likes_count
      and new.updated_at is not distinct from old.updated_at
    ) and (
    new.id is distinct from old.id or
    new.author_user_id is distinct from old.author_user_id or
    new.author_member_id is distinct from old.author_member_id or
    new.is_official is distinct from old.is_official or
    new.is_pinned is distinct from old.is_pinned or
    new.is_reported is distinct from old.is_reported or
    new.status is distinct from old.status or
    new.created_at is distinct from old.created_at or
    new.title is distinct from old.title or
    new.body is distinct from old.body or
    new.category is distinct from old.category
    )
  ) then
    raise exception 'Only Council moderators may change post content or moderation fields';
  end if;
  return new;
end;
$$;

create or replace function public.protect_paynow_payment_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and old.provider = 'paynow' and (
    new.member_id is distinct from old.member_id or
    new.purpose is distinct from old.purpose or
    new.description is distinct from old.description or
    new.amount is distinct from old.amount or
    new.currency is distinct from old.currency or
    new.reference is distinct from old.reference or
    new.provider is distinct from old.provider or
    new.status is distinct from old.status or
    new.provider_reference is distinct from old.provider_reference or
    new.billing_period_start is distinct from old.billing_period_start or
    new.billing_period_end is distinct from old.billing_period_end or
    new.paid_at is distinct from old.paid_at
  ) then
    raise exception 'Paynow transactions can only be updated by the payment service';
  end if;
  return new;
end;
$$;

create or replace function public.confirm_paynow_payment(
  p_reference text,
  p_amount numeric,
  p_provider_reference text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the payment service';
  end if;
  select * into v_payment from public.payments
  where reference = p_reference for update;
  if not found then raise exception 'Payment reference not found'; end if;
  if v_payment.provider <> 'paynow' then raise exception 'Payment is not a Paynow transaction'; end if;
  if v_payment.amount <> p_amount then raise exception 'Payment amount does not match'; end if;
  if v_payment.status = 'paid' then return; end if;
  if v_payment.status in ('failed', 'cancelled', 'expired', 'refunded') then
    raise exception 'Payment is no longer payable';
  end if;
  if v_payment.status <> 'pending' then raise exception 'Payment is not pending'; end if;

  update public.payments
  set status = 'paid', paid_at = now(), method = coalesce(method, 'Paynow'),
      provider_reference = nullif(p_provider_reference, '')
  where id = v_payment.id;

  if v_payment.purpose = 'annual_subscription' then
    if v_payment.billing_period_start is null or v_payment.billing_period_end is null then
      raise exception 'Subscription payment is missing its billing period';
    end if;
    insert into public.member_subscriptions (
      member_id, payment_id, period_start, period_end, amount, status, paid_at
    )
    values (
      v_payment.member_id, v_payment.id, v_payment.billing_period_start,
      v_payment.billing_period_end, v_payment.amount, 'paid', now()
    )
    on conflict (payment_id) do update
      set period_start = excluded.period_start, period_end = excluded.period_end,
          amount = excluded.amount, status = 'paid', paid_at = now();
    update public.members
    set membership_status = 'active',
        subscription_status = 'paid',
        paid_until = greatest(coalesce(paid_until, v_payment.billing_period_end), v_payment.billing_period_end)
    where id = v_payment.member_id;
  end if;

  update public.payment_provider_attempts
  set provider_reference = coalesce(nullif(p_provider_reference, ''), provider_reference),
      provider_status = 'Paid', updated_at = now()
  where payment_id = v_payment.id;
end;
$$;

create or replace function public.apply_paynow_payment_status(
  p_reference text,
  p_amount numeric,
  p_provider_reference text,
  p_status public.payment_status
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
begin
  if auth.uid() is not null then
    raise exception 'This operation is restricted to the payment service';
  end if;
  if p_status = 'paid' then
    perform public.confirm_paynow_payment(p_reference, p_amount, p_provider_reference);
    return;
  end if;
  if p_status not in ('pending', 'failed', 'cancelled', 'expired') then
    raise exception 'Unsupported Paynow payment status';
  end if;
  select * into v_payment from public.payments
  where reference = p_reference for update;
  if not found then raise exception 'Payment reference not found'; end if;
  if v_payment.provider <> 'paynow' then raise exception 'Payment is not a Paynow transaction'; end if;
  if v_payment.amount <> p_amount then raise exception 'Payment amount does not match'; end if;
  if v_payment.status = 'paid' then return; end if;
  if v_payment.status in ('failed', 'cancelled', 'expired', 'refunded') then return; end if;

  update public.payments set status = p_status where id = v_payment.id;
  update public.payment_provider_attempts
  set provider_reference = coalesce(nullif(p_provider_reference, ''), provider_reference),
      provider_status = p_status::text, updated_at = now()
  where payment_id = v_payment.id;
end;
$$;

create or replace function public.create_notification_campaign(
  p_title text,
  p_body text,
  p_category public.notification_category,
  p_recipient_group text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_campaign_id uuid;
  v_count integer;
begin
  if not private.is_staff() then raise exception 'Only Council staff may send notifications'; end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null
     or nullif(btrim(coalesce(p_body, '')), '') is null then
    raise exception 'A notification title and message are required';
  end if;
  if p_recipient_group not in (
    'all_members', 'active_members', 'outstanding_subscriptions', 'selected_members'
  ) then
    raise exception 'Invalid notification recipient group';
  end if;

  insert into public.notification_campaigns (
    title, body, category, recipient_group, recipient_count,
    whatsapp_requested, sms_requested, email_requested, status, created_by, sent_at
  )
  values (
    btrim(p_title), btrim(p_body), p_category, p_recipient_group, 0,
    false, false, false, 'sent', auth.uid(), now()
  )
  returning id into v_campaign_id;

  with recipients as (
    select m.id
    from public.members m
    where case p_recipient_group
      when 'active_members' then m.membership_status = 'active'
      when 'outstanding_subscriptions' then m.subscription_status <> 'paid'
      when 'selected_members' then m.id = any(coalesce(p_member_ids, '{}'::uuid[]))
      else true
    end
  ), inserted as (
    insert into public.notifications (member_id, title, body, category)
    select r.id, btrim(p_title), btrim(p_body), p_category from recipients r
    returning member_id
  )
  select count(*)::integer into v_count from inserted;

  update public.notification_campaigns
  set recipient_count = v_count
  where id = v_campaign_id;
  return v_campaign_id;
end;
$$;

create or replace function public.publish_gazette(p_year integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_gazette_id uuid;
  v_count integer;
begin
  if not private.can_manage_members() then raise exception 'Only Council registrars may publish a Gazette'; end if;
  if p_year < 1900 or p_year > 9999 then raise exception 'Invalid Gazette year'; end if;

  insert into public.gazettes (year, status)
  values (p_year, 'draft')
  on conflict (year) do update set status = 'draft', updated_at = now()
  returning id into v_gazette_id;

  delete from public.gazette_entries where gazette_id = v_gazette_id;
  insert into public.gazette_entries (
    gazette_id, member_id, full_name, registration_number, category, province, position
  )
  select
    v_gazette_id, m.id, m.full_name, m.registration_number,
    m.registration_category, m.province,
    row_number() over (order by m.full_name, m.registration_number)::integer
  from public.members m
  where m.membership_status = 'active' and m.subscription_status = 'paid';
  get diagnostics v_count = row_count;

  update public.gazettes
  set status = 'published', entry_count = v_count, published_at = now(),
      published_by = auth.uid(), updated_at = now()
  where id = v_gazette_id;
end;
$$;

create or replace function public.audit_row_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_record_id uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  begin
    v_record_id := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
  exception when invalid_text_representation then
    v_record_id := null;
  end;
  insert into public.audit_logs (
    actor_user_id, action, table_name, record_id, old_data, new_data,
    entity_type, entity_id, metadata
  )
  values (
    auth.uid(), lower(tg_op), tg_table_name, v_record_id, v_old, v_new,
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id'),
    jsonb_build_object(
      'operation', lower(tg_op),
      'table_name', tg_table_name,
      'old_data', v_old,
      'new_data', v_new
    )
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'user_profiles', 'members', 'payments', 'payment_provider_attempts',
    'practices', 'posts', 'app_settings', 'gazettes'
  ] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end $$;

drop trigger if exists protect_member_managed_fields on public.members;
create trigger protect_member_managed_fields
  before update on public.members
  for each row execute function public.protect_member_managed_fields();

drop trigger if exists protect_user_profile_fields on public.user_profiles;
create trigger protect_user_profile_fields
  before update on public.user_profiles
  for each row execute function public.protect_user_profile_fields();

drop trigger if exists protect_practice_review_fields on public.practices;
create trigger protect_practice_review_fields
  before update on public.practices
  for each row execute function public.protect_practice_review_fields();

drop trigger if exists protect_post_moderation_fields on public.posts;
create trigger protect_post_moderation_fields
  before update on public.posts
  for each row execute function public.protect_post_moderation_fields();

drop trigger if exists protect_post_report_review_fields on public.post_reports;
create trigger protect_post_report_review_fields
  before update on public.post_reports
  for each row execute function public.protect_post_report_review_fields();

drop trigger if exists protect_paynow_payment_fields on public.payments;
create trigger protect_paynow_payment_fields
  before update on public.payments
  for each row execute function public.protect_paynow_payment_fields();

do $$
declare
  t text;
begin
  foreach t in array array['members', 'payments', 'practices', 'posts'] loop
    execute format('drop trigger if exists audit_row_change on public.%I', t);
    execute format(
      'create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
      t
    );
  end loop;
end $$;

alter table public.user_profiles enable row level security;
alter table public.registration_categories enable row level security;
alter table public.community_categories enable row level security;
alter table public.member_email_otp_challenges enable row level security;
alter table public.members enable row level security;
alter table public.member_qualifications enable row level security;
alter table public.payments enable row level security;
alter table public.payment_provider_attempts enable row level security;
alter table public.payment_callback_events enable row level security;
alter table public.member_subscriptions enable row level security;
alter table public.practices enable row level security;
alter table public.practice_documents enable row level security;
alter table public.posts enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_bookmarks enable row level security;
alter table public.post_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_campaigns enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.payment_sms_notifications enable row level security;
alter table public.payment_email_notifications enable row level security;
alter table public.community_comment_email_notifications enable row level security;
alter table public.payment_products enable row level security;
alter table public.app_settings enable row level security;
alter table public.gazettes enable row level security;
alter table public.gazette_entries enable row level security;
alter table public.audit_logs enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant execute on all functions in schema private to authenticated, service_role;
grant select on public.registration_categories, public.community_categories to anon, authenticated;
grant insert, update, delete on public.registration_categories, public.community_categories to authenticated;
revoke all on public.members from anon;
grant select (
  id, full_name, registration_number, registration_category,
  membership_status, subscription_status, province
) on public.members to anon;
grant select on public.gazettes, public.gazette_entries to anon, authenticated;
grant select, insert, update, delete on public.user_profiles, public.members,
  public.member_qualifications, public.payments, public.practices, public.practice_documents,
  public.posts, public.post_comments, public.post_reactions, public.post_bookmarks,
  public.post_reports, public.notifications, public.notification_campaigns,
  public.app_settings, public.gazettes, public.gazette_entries,
  public.payment_products to authenticated;
grant select on public.payment_provider_attempts, public.payment_callback_events,
  public.member_subscriptions, public.notification_deliveries, public.audit_logs to authenticated;
grant usage, select on sequence public.member_registration_number_seq to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.get_member_login_status(text) to anon, authenticated;
grant execute on function public.get_member_email_for_otp(text) to service_role;
grant execute on function public.verify_member_email_otp(uuid, text, text) to service_role;
grant execute on function public.claim_member_email_otp(uuid, text, text) to service_role;
grant execute on function public.claim_member_account(text) to authenticated;
grant execute on function public.register_member_account(text, text, text, text, text) to authenticated;
grant execute on function public.create_notification_campaign(text, text, public.notification_category, text, uuid[]) to authenticated;
grant execute on function public.publish_gazette(integer) to authenticated;
grant execute on function public.confirm_paynow_payment(text, numeric, text) to service_role;
grant execute on function public.apply_paynow_payment_status(text, numeric, text, public.payment_status) to service_role;
grant execute on function public.claim_payment_sms_notification(uuid) to service_role;
grant execute on function public.claim_payment_email_notification(uuid) to service_role;
grant execute on function public.claim_community_comment_email_notification(uuid) to service_role;

revoke all on public.payment_provider_attempts, public.payment_callback_events,
  public.notification_deliveries, public.payment_sms_notifications,
  public.payment_email_notifications, public.community_comment_email_notifications,
  public.audit_logs
  from anon, authenticated;
revoke all on public.member_email_otp_challenges from anon, authenticated;
revoke all on function public.confirm_paynow_payment(text, numeric, text) from public, anon, authenticated;
revoke all on function public.apply_paynow_payment_status(text, numeric, text, public.payment_status) from public, anon, authenticated;
revoke all on function public.claim_payment_sms_notification(uuid) from public, anon, authenticated;
revoke all on function public.claim_payment_email_notification(uuid) from public, anon, authenticated;
revoke all on function public.claim_community_comment_email_notification(uuid) from public, anon, authenticated;
revoke all on function public.get_member_email_for_otp(text) from public, anon, authenticated;
revoke all on function public.verify_member_email_otp(uuid, text, text) from public, anon, authenticated;
revoke all on function public.claim_member_email_otp(uuid, text, text) from public, anon, authenticated;
revoke all on function public.claim_member_account(text) from public, anon;
revoke all on function public.register_member_account(text, text, text, text, text) from public, anon;

drop policy if exists profiles_read_self_or_staff on public.user_profiles;
create policy profiles_read_self_or_staff on public.user_profiles
  for select to authenticated using (id = (select auth.uid()) or (select private.is_staff()));
drop policy if exists profiles_update_self_or_admin on public.user_profiles;
create policy profiles_update_self_or_admin on public.user_profiles
  for update to authenticated using (
    id = (select auth.uid()) or (select private.has_any_role(array['admin'::public.app_role, 'super_admin'::public.app_role]))
  ) with check (
    id = (select auth.uid()) or (select private.has_any_role(array['admin'::public.app_role, 'super_admin'::public.app_role]))
  );

drop policy if exists registration_categories_read_active on public.registration_categories;
create policy registration_categories_read_active on public.registration_categories
  for select to anon, authenticated using (active or (select private.can_manage_members()));
drop policy if exists registration_categories_manage_staff on public.registration_categories;
create policy registration_categories_manage_staff on public.registration_categories
  for all to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));
drop policy if exists community_categories_read_active on public.community_categories;
create policy community_categories_read_active on public.community_categories
  for select to anon, authenticated using (active or (select private.is_staff()));
drop policy if exists community_categories_manage_staff on public.community_categories;
create policy community_categories_manage_staff on public.community_categories
  for all to authenticated using ((select private.is_staff()))
  with check ((select private.is_staff()));

drop policy if exists members_public_register on public.members;
create policy members_public_register on public.members
  for select to anon using (membership_status = 'active' and subscription_status = 'paid');
drop policy if exists members_read_self_or_staff on public.members;
create policy members_read_self_or_staff on public.members
  for select to authenticated using (
    auth_user_id = (select auth.uid()) or (select private.can_manage_members())
  );
drop policy if exists members_read_verified_community on public.members;
create policy members_read_verified_community on public.members
  for select to authenticated using (
    membership_status = 'active' and subscription_status = 'paid'
  );
drop policy if exists members_update_self_or_staff on public.members;
create policy members_update_self_or_staff on public.members
  for update to authenticated using (
    auth_user_id = (select auth.uid()) or (select private.can_manage_members())
  ) with check (
    auth_user_id = (select auth.uid()) or (select private.can_manage_members())
  );
drop policy if exists members_insert_staff on public.members;
create policy members_insert_staff on public.members
  for insert to authenticated with check ((select private.can_manage_members()));
drop policy if exists members_delete_staff on public.members;
create policy members_delete_staff on public.members
  for delete to authenticated using ((select private.can_manage_members()));

drop policy if exists qualifications_read_owner_or_staff on public.member_qualifications;
create policy qualifications_read_owner_or_staff on public.member_qualifications
  for select to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  );
drop policy if exists qualifications_manage_owner_or_staff on public.member_qualifications;
create policy qualifications_manage_owner_or_staff on public.member_qualifications
  for all to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  ) with check (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  );

drop policy if exists payments_read_owner_or_staff on public.payments;
create policy payments_read_owner_or_staff on public.payments
  for select to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_payments())
  );
drop policy if exists payments_manage_finance on public.payments;
create policy payments_manage_finance on public.payments
  for all to authenticated using ((select private.can_manage_payments()))
  with check ((select private.can_manage_payments()));
drop policy if exists payment_products_read_active_or_staff on public.payment_products;
create policy payment_products_read_active_or_staff on public.payment_products
  for select to authenticated using (active or (select private.is_staff()));
drop policy if exists payment_products_manage_staff on public.payment_products;
create policy payment_products_manage_staff on public.payment_products
  for all to authenticated using ((select private.is_staff()))
  with check ((select private.is_staff()));
drop policy if exists subscriptions_read_owner_or_staff on public.member_subscriptions;
create policy subscriptions_read_owner_or_staff on public.member_subscriptions
  for select to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_payments())
  );

drop policy if exists practices_read_owner_or_staff on public.practices;
create policy practices_read_owner_or_staff on public.practices
  for select to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  );
drop policy if exists practices_insert_owner on public.practices;
create policy practices_insert_owner on public.practices
  for insert to authenticated with check (
    member_id = (select private.current_member_id())
    or (select private.can_manage_members())
  );
drop policy if exists practices_update_owner_or_staff on public.practices;
create policy practices_update_owner_or_staff on public.practices
  for update to authenticated using (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  ) with check (
    member_id = (select private.current_member_id()) or (select private.can_manage_members())
  );
drop policy if exists practices_delete_staff on public.practices;
create policy practices_delete_staff on public.practices
  for delete to authenticated using ((select private.can_manage_members()));

drop policy if exists practice_documents_read_owner_or_staff on public.practice_documents;
create policy practice_documents_read_owner_or_staff on public.practice_documents
  for select to authenticated using (
    exists (
      select 1 from public.practices p
      where p.id = practice_id and (
        p.member_id = (select private.current_member_id()) or (select private.can_manage_members())
      )
    )
  );
drop policy if exists practice_documents_insert_owner_or_staff on public.practice_documents;
create policy practice_documents_insert_owner_or_staff on public.practice_documents
  for insert to authenticated with check (
    exists (
      select 1 from public.practices p
      where p.id = practice_id and (
        p.member_id = (select private.current_member_id()) or (select private.can_manage_members())
      )
    )
  );
drop policy if exists practice_documents_delete_owner_or_staff on public.practice_documents;
create policy practice_documents_delete_owner_or_staff on public.practice_documents
  for delete to authenticated using (
    exists (
      select 1 from public.practices p
      where p.id = practice_id and (
        p.member_id = (select private.current_member_id()) or (select private.can_manage_members())
      )
    )
  );

drop policy if exists posts_read_published on public.posts;
create policy posts_read_published on public.posts
  for select to authenticated using (
    status = 'published' or (select private.can_moderate())
  );
drop policy if exists posts_insert_signed_in on public.posts;
create policy posts_insert_signed_in on public.posts
  for insert to authenticated with check (
    author_user_id = (select auth.uid())
    and (author_member_id is null or author_member_id = (select private.current_member_id()))
  );
drop policy if exists posts_update_signed_in on public.posts;
create policy posts_update_signed_in on public.posts
  for update to authenticated using (
    author_member_id = (select private.current_member_id())
    or (select private.can_moderate())
  ) with check (
    status in ('published', 'hidden', 'removed')
  );
drop policy if exists posts_delete_moderator on public.posts;
create policy posts_delete_moderator on public.posts
  for delete to authenticated using ((select private.can_moderate()));

drop policy if exists comments_read_published on public.post_comments;
create policy comments_read_published on public.post_comments
  for select to authenticated using (
    exists (select 1 from public.posts p where p.id = post_id and (
      p.status = 'published' or (select private.can_moderate())
    ))
  );
drop policy if exists comments_insert_member on public.post_comments;
create policy comments_insert_member on public.post_comments
  for insert to authenticated with check (
    author_user_id = (select auth.uid())
    and author_member_id = (select private.current_member_id())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published')
  );
drop policy if exists comments_delete_owner_or_staff on public.post_comments;
create policy comments_delete_owner_or_staff on public.post_comments
  for delete to authenticated using (
    author_user_id = (select auth.uid()) or (select private.can_moderate())
  );

drop policy if exists reactions_manage_owner on public.post_reactions;
create policy reactions_manage_owner on public.post_reactions
  for all to authenticated using (member_id = (select private.current_member_id()))
  with check (
    member_id = (select private.current_member_id())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published')
  );
drop policy if exists bookmarks_manage_owner on public.post_bookmarks;
create policy bookmarks_manage_owner on public.post_bookmarks
  for all to authenticated using (member_id = (select private.current_member_id()))
  with check (member_id = (select private.current_member_id()));

drop policy if exists reports_read_staff on public.post_reports;
create policy reports_read_staff on public.post_reports
  for select to authenticated using (
    reporter_member_id = (select private.current_member_id()) or (select private.can_moderate())
  );
drop policy if exists reports_insert_member on public.post_reports;
create policy reports_insert_member on public.post_reports
  for insert to authenticated with check (
    reporter_member_id = (select private.current_member_id())
  );
drop policy if exists reports_update_moderator on public.post_reports;
create policy reports_update_moderator on public.post_reports
  for update to authenticated using (
    reporter_member_id = (select private.current_member_id()) or (select private.can_moderate())
  ) with check (
    reporter_member_id = (select private.current_member_id()) or (select private.can_moderate())
  );

drop policy if exists notifications_read_owner_or_staff on public.notifications;
create policy notifications_read_owner_or_staff on public.notifications
  for select to authenticated using (
    member_id = (select private.current_member_id()) or (select private.is_staff())
  );
drop policy if exists notifications_update_owner_or_staff on public.notifications;
create policy notifications_update_owner_or_staff on public.notifications
  for update to authenticated using (
    member_id = (select private.current_member_id()) or (select private.is_staff())
  ) with check (
    member_id = (select private.current_member_id()) or (select private.is_staff())
  );
drop policy if exists campaigns_read_staff on public.notification_campaigns;
create policy campaigns_read_staff on public.notification_campaigns
  for select to authenticated using ((select private.is_staff()));
drop policy if exists deliveries_read_staff on public.notification_deliveries;
create policy deliveries_read_staff on public.notification_deliveries
  for select to authenticated using ((select private.is_staff()));

drop policy if exists settings_read_authenticated on public.app_settings;
create policy settings_read_authenticated on public.app_settings
  for select to authenticated using (true);
drop policy if exists settings_update_staff on public.app_settings;
create policy settings_update_staff on public.app_settings
  for update to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));

drop policy if exists gazettes_read_published on public.gazettes;
create policy gazettes_read_published on public.gazettes
  for select to anon, authenticated using (
    status = 'published' or (select private.can_manage_members())
  );
drop policy if exists gazettes_manage_staff on public.gazettes;
create policy gazettes_manage_staff on public.gazettes
  for all to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));
drop policy if exists gazette_entries_read_published on public.gazette_entries;
create policy gazette_entries_read_published on public.gazette_entries
  for select to anon, authenticated using (
    exists (
      select 1 from public.gazettes g
      where g.id = gazette_id and (
        g.status = 'published' or (select private.can_manage_members())
      )
    )
  );
drop policy if exists gazette_entries_manage_staff on public.gazette_entries;
create policy gazette_entries_manage_staff on public.gazette_entries
  for all to authenticated using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));

drop policy if exists audit_logs_read_staff on public.audit_logs;
create policy audit_logs_read_staff on public.audit_logs
  for select to authenticated using (
    (select private.has_any_role(array['admin'::public.app_role, 'super_admin'::public.app_role]))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'member-files', 'member-files', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-posts', 'community-posts', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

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

drop policy if exists community_post_images_insert on storage.objects;
create policy community_post_images_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'community-posts'
    and (storage.foldername(name))[1] = (select private.current_member_id())::text
  );
drop policy if exists community_post_images_read on storage.objects;
create policy community_post_images_read on storage.objects
  for select to public using (bucket_id = 'community-posts');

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

create or replace function public.verify_veterinarian(p_query text)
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

grant execute on function public.get_member_login_status(text) to anon, authenticated;
grant execute on function public.verify_veterinarian(text) to anon, authenticated;
grant execute on function public.get_member_email_for_otp(text) to service_role;
grant execute on function public.verify_member_email_otp(uuid, text, text) to service_role;
grant execute on function public.claim_member_email_otp(uuid, text, text) to service_role;
grant execute on function public.claim_member_account(text) to authenticated;
grant execute on function public.register_member_account(text, text, text, text, text) to authenticated;
grant execute on function public.create_notification_campaign(text, text, public.notification_category, text, uuid[]) to authenticated;
grant execute on function public.publish_gazette(integer) to authenticated;
grant execute on function public.confirm_paynow_payment(text, numeric, text) to service_role;
grant execute on function public.apply_paynow_payment_status(text, numeric, text, public.payment_status) to service_role;
grant execute on function public.claim_payment_sms_notification(uuid) to service_role;
grant execute on function public.claim_payment_email_notification(uuid) to service_role;
grant execute on function public.claim_community_comment_email_notification(uuid) to service_role;

create or replace function public.record_manual_member_payment(
  p_member_id uuid,
  p_amount numeric,
  p_method text,
  p_period_start date,
  p_period_end date,
  p_paid_at timestamptz default now()
)
returns table (
  payment_id uuid,
  payment_reference text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
  v_reference text;
  v_member_name text;
begin
  if auth.uid() is null or not private.is_staff() then
    raise exception 'Only Council staff may record manual payments';
  end if;
  if p_member_id is null then raise exception 'A member is required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'A valid payment amount is required'; end if;
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'A valid subscription period is required';
  end if;
  if nullif(btrim(coalesce(p_method, '')), '') is null then
    raise exception 'A payment method is required';
  end if;
  select m.full_name into v_member_name from public.members m where m.id = p_member_id;
  if v_member_name is null then raise exception 'Member was not found'; end if;

  v_reference := 'CASH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.payments (
    member_id, purpose, description, amount, currency, reference, provider, method,
    status, billing_period_start, billing_period_end, paid_at
  ) values (
    p_member_id, 'annual_subscription',
    'Annual subscription ' || to_char(p_period_start, 'YYYY') || '-' || to_char(p_period_end, 'YYYY'),
    p_amount, 'USD', v_reference, 'manual', btrim(p_method), 'paid',
    p_period_start, p_period_end, coalesce(p_paid_at, now())
  ) returning id into v_payment_id;

  insert into public.member_subscriptions (
    member_id, payment_id, period_start, period_end, amount, status, paid_at
  ) values (
    p_member_id, v_payment_id, p_period_start, p_period_end, p_amount,
    'paid', coalesce(p_paid_at, now())
  );

  update public.members
  set membership_status = 'active',
      subscription_status = 'paid',
      paid_until = greatest(coalesce(paid_until, p_period_end), p_period_end)
  where id = p_member_id;

  insert into public.notifications (
    member_id, title, body, category
  )
  values (
    p_member_id,
    'Subscription Payment Recorded',
    'Your subscription payment of $' || to_char(p_amount, 'FM999999990.00')
      || ' was recorded. Your membership is active until '
      || to_char(p_period_end, 'DD Mon YYYY') || '.',
    'payments'
  );

  insert into public.notification_deliveries (
    campaign_id, member_id, channel, status, sent_at
  )
  values (
    null, p_member_id, 'in_app', 'sent', coalesce(p_paid_at, now())
  );

  return query select v_payment_id, v_reference;
end;
$$;

grant execute on function public.record_manual_member_payment(uuid, numeric, text, date, date, timestamptz)
  to authenticated;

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
  alter column campaign_id drop not null;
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
drop policy if exists payment_products_delete_admin on public.payment_products;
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

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'members'
  ) then
    alter publication supabase_realtime add table public.members;
  end if;
end;
$$;

commit;
