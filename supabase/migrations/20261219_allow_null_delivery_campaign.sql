begin;

alter table public.notification_deliveries
  alter column campaign_id drop not null;

commit;
