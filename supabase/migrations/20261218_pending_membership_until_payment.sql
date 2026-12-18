alter table public.members
  alter column membership_status set default 'pending';

update public.members
set membership_status = 'pending'
where membership_status = 'active'
  and subscription_status != 'paid';

update public.members
set membership_status = 'active'
where membership_status != 'suspended'
  and membership_status != 'lapsed'
  and subscription_status = 'paid'
  and paid_until is not null
  and paid_until >= current_date;

update public.members
set membership_status = 'pending'
where membership_status != 'suspended'
  and membership_status != 'lapsed'
  and (
    subscription_status != 'paid'
    or paid_until is null
    or paid_until < current_date
  );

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
  if exists (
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
    v_registration_number := 'CVSZ/' || pg_catalog.nextval('public.member_registration_number_seq'::regclass)::text;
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
