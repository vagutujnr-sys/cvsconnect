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
