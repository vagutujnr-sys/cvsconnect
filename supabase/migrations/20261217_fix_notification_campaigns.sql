alter table public.notification_campaigns
  add column if not exists recipient_count integer;

update public.notification_campaigns
set recipient_count = 0
where recipient_count is null;

alter table public.notification_campaigns
  alter column recipient_count set default 0,
  alter column recipient_count set not null;

alter table public.notification_campaigns
  add column if not exists sms_requested boolean;
alter table public.notification_campaigns
  add column if not exists email_requested boolean;
alter table public.notification_campaigns
  add column if not exists whatsapp_requested boolean;
alter table public.notification_campaigns
  add column if not exists status text;
alter table public.notification_campaigns
  add column if not exists sent_at timestamptz;

update public.notification_campaigns
set sms_requested = coalesce(sms_requested, false),
    email_requested = coalesce(email_requested, false),
    whatsapp_requested = coalesce(whatsapp_requested, false),
    status = coalesce(status, 'sent')
where sms_requested is null
   or email_requested is null
   or whatsapp_requested is null
   or status is null;

alter table public.notification_campaigns
  alter column sms_requested set default false,
  alter column sms_requested set not null,
  alter column email_requested set default false,
  alter column email_requested set not null,
  alter column whatsapp_requested set default false,
  alter column whatsapp_requested set not null,
  alter column status set default 'sent',
  alter column status set not null;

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
  if auth.uid() is null or not private.is_staff() then
    raise exception 'Only Council staff may create notification campaigns';
  end if;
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
    whatsapp_requested, sms_requested, email_requested, status,
    created_by, sent_at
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
      when 'outstanding_subscriptions' then m.subscription_status != 'paid'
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

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.notification_campaigns(id) on delete cascade,
  member_id uuid references public.members(id) on delete cascade,
  channel text not null,
  status text not null default 'queued',
  provider_reference text,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.notification_deliveries
  add column if not exists campaign_id uuid references public.notification_campaigns(id) on delete cascade,
  add column if not exists member_id uuid references public.members(id) on delete cascade,
  add column if not exists channel text,
  add column if not exists status text,
  add column if not exists provider_reference text,
  add column if not exists error_message text,
  add column if not exists created_at timestamptz default now(),
  add column if not exists sent_at timestamptz;

update public.notification_deliveries
set channel = 'in_app'
where channel is null;

alter table public.notification_deliveries
  alter column channel set not null,
  alter column status set default 'queued';

update public.notification_deliveries
set status = 'queued'
where status is null;

alter table public.notification_deliveries
  alter column status set not null,
  alter column created_at set default now();

alter table public.notification_deliveries
  drop constraint if exists notification_deliveries_channel_check;
alter table public.notification_deliveries
  add constraint notification_deliveries_channel_check
  check (channel in ('in_app', 'email', 'whatsapp', 'sms'));

alter table public.notification_deliveries
  drop constraint if exists notification_deliveries_status_check;
alter table public.notification_deliveries
  add constraint notification_deliveries_status_check
  check (status in ('queued', 'processing', 'sent', 'failed', 'skipped'));

create index if not exists notification_deliveries_campaign_idx
  on public.notification_deliveries (campaign_id, created_at desc);

alter table public.notification_deliveries enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
