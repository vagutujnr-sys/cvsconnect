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

  select * into v_payment
  from public.payments
  where reference = p_reference
  for update;
  if not found then raise exception 'Payment reference not found'; end if;
  if v_payment.provider <> 'paynow' then raise exception 'Payment is not a Paynow transaction'; end if;
  if v_payment.amount <> p_amount then raise exception 'Payment amount does not match'; end if;
  if v_payment.status = 'paid' then return; end if;
  if v_payment.status in ('failed', 'cancelled', 'expired', 'refunded') then
    raise exception 'Payment is no longer payable';
  end if;
  if v_payment.status <> 'pending' then raise exception 'Payment is not pending'; end if;

  update public.payments
  set status = 'paid',
      paid_at = now(),
      method = coalesce(method, 'Paynow'),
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
      set period_start = excluded.period_start,
          period_end = excluded.period_end,
          amount = excluded.amount,
          status = 'paid',
          paid_at = now();

    update public.members
    set membership_status = 'active',
        subscription_status = 'paid',
        paid_until = greatest(
          coalesce(paid_until, v_payment.billing_period_end),
          v_payment.billing_period_end
        )
    where id = v_payment.member_id;
  end if;

  update public.payment_provider_attempts
  set provider_reference = coalesce(nullif(p_provider_reference, ''), provider_reference),
      provider_status = 'Paid',
      updated_at = now()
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

  select * into v_payment
  from public.payments
  where reference = p_reference
  for update;
  if not found then raise exception 'Payment reference not found'; end if;
  if v_payment.provider <> 'paynow' then raise exception 'Payment is not a Paynow transaction'; end if;
  if v_payment.amount <> p_amount then raise exception 'Payment amount does not match'; end if;
  if v_payment.status = 'paid' then return; end if;
  if v_payment.status in ('failed', 'cancelled', 'expired', 'refunded') then return; end if;

  update public.payments
  set status = p_status
  where id = v_payment.id;
  update public.payment_provider_attempts
  set provider_reference = coalesce(nullif(p_provider_reference, ''), provider_reference),
      provider_status = p_status::text,
      updated_at = now()
  where payment_id = v_payment.id;
end;
$$;

revoke all on function public.confirm_paynow_payment(text, numeric, text)
  from public, anon, authenticated;
revoke all on function public.apply_paynow_payment_status(text, numeric, text, public.payment_status)
  from public, anon, authenticated;
grant execute on function public.confirm_paynow_payment(text, numeric, text) to service_role;
grant execute on function public.apply_paynow_payment_status(text, numeric, text, public.payment_status)
  to service_role;
