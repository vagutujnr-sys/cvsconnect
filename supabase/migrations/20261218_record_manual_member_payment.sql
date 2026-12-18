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
  v_period_start date := p_period_start;
  v_period_end date := p_period_end;
begin
  if auth.uid() is null or not private.is_staff() then
    raise exception 'Only Council staff may record manual payments';
  end if;
  if p_member_id is null then
    raise exception 'A member is required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'A valid payment amount is required';
  end if;
  if v_period_start is null or v_period_end is null or v_period_end < v_period_start then
    raise exception 'A valid subscription period is required';
  end if;
  if nullif(btrim(coalesce(p_method, '')), '') is null then
    raise exception 'A payment method is required';
  end if;

  select m.full_name into v_member_name
  from public.members m
  where m.id = p_member_id;
  if v_member_name is null then
    raise exception 'Member was not found';
  end if;

  v_reference := 'CASH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.payments (
    member_id,
    purpose,
    description,
    amount,
    currency,
    reference,
    provider,
    method,
    status,
    billing_period_start,
    billing_period_end,
    paid_at
  )
  values (
    p_member_id,
    'annual_subscription',
    'Annual subscription ' || to_char(v_period_start, 'YYYY') || '-' || to_char(v_period_end, 'YYYY'),
    p_amount,
    'USD',
    v_reference,
    'manual',
    btrim(p_method),
    'paid',
    v_period_start,
    v_period_end,
    coalesce(p_paid_at, now())
  )
  returning id into v_payment_id;

  insert into public.member_subscriptions (
    member_id,
    payment_id,
    period_start,
    period_end,
    amount,
    status,
    paid_at
  )
  values (
    p_member_id,
    v_payment_id,
    v_period_start,
    v_period_end,
    p_amount,
    'paid',
    coalesce(p_paid_at, now())
  );

  update public.members
  set membership_status = 'active',
      subscription_status = 'paid',
      paid_until = greatest(coalesce(paid_until, v_period_end), v_period_end)
  where id = p_member_id;

  insert into public.notifications (
    member_id,
    title,
    body,
    category
  )
  values (
    p_member_id,
    'Subscription Payment Recorded',
    'Your subscription payment of $' || to_char(p_amount, 'FM999999990.00')
      || ' was recorded. Your membership is active until '
      || to_char(v_period_end, 'DD Mon YYYY') || '.',
    'payments'
  );

  insert into public.notification_deliveries (
    campaign_id,
    member_id,
    channel,
    status,
    sent_at
  )
  values (
    null,
    p_member_id,
    'in_app',
    'sent',
    coalesce(p_paid_at, now())
  );

  return query select v_payment_id, v_reference;
end;
$$;

grant execute on function public.record_manual_member_payment(uuid, numeric, text, date, date, timestamptz)
  to authenticated;
