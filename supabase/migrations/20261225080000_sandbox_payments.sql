-- Simulated payment gateway (wallets and card) for the full order cycle.
--
-- `payments.provider = 'sandbox'` marks a payment that a simulated gateway settles instead of the seller. No money moves
-- and nothing is held (BR-11); the amount is still the order's total (BR-09, set by guard_payments_insert); no card number,
-- CVC, PIN or OTP is ever stored (BR-14): an event keeps only the channel, the last four digits and a `TXN-` reference.
-- Cash on delivery stays `provider = 'manual'` and the seller decides it exactly as before.
--
-- Rules, all enforced here so a direct PostgREST call and an API call end in the same place:
--   * only the backend settles a sandbox payment (`start_sandbox_payment`, `settle_sandbox_payment`: EXECUTE for
--     service_role only), after it has checked that the caller is the order's buyer; a signed-in user cannot call them;
--   * a seller can neither confirm nor fail a sandbox payment (the gateway decides, not the seller);
--   * "seller accepts first": a sandbox order can be confirmed only once its latest payment is successful;
--   * an order that ends without being fulfilled (cancelled, rejected, expired, payment_failed, refunded) records the
--     outcome on its sandbox payment: successful becomes refunded, an open one becomes cancelled. It only records;
--     ZaraiLink holds no funds to return (BR-11).

-- ── start: the buyer submitted the wallet number or card; the gateway sent its challenge ─────────────────────────────

create or replace function public.start_sandbox_payment(
  p_payment_id uuid,
  p_buyer_id uuid,
  p_channel text,
  p_last4 text,
  p_scenario text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay record;
  order_status text;
begin
  select p.id, p.buyer_id, p.provider, p.status, p.order_id into pay
  from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if pay.provider is distinct from 'sandbox' then
    raise exception 'This payment is not made through the payment gateway' using errcode = '23514';
  end if;
  if pay.buyer_id is distinct from p_buyer_id then
    raise exception 'You can only pay for your own order' using errcode = '42501';
  end if;
  if pay.status not in ('pending', 'processing') then
    raise exception 'This payment is already %', pay.status using errcode = '23514';
  end if;
  select o.status::text into order_status from public.orders o where o.id = pay.order_id;
  if order_status not in ('pending', 'confirmed') then
    raise exception 'An order that is % cannot be paid', order_status using errcode = '23514';
  end if;
  if p_scenario not in ('success', 'declined', 'insufficient_funds', 'timeout') then
    raise exception 'Unknown scenario' using errcode = '22023';
  end if;

  update public.payments set status = 'processing' where id = p_payment_id and status = 'pending';
  insert into public.payment_transactions (payment_id, event_type, payload)
  values (p_payment_id, 'sandbox_authorised', jsonb_build_object('channel', p_channel, 'last4', p_last4, 'scenario', p_scenario));
end;
$$;

-- ── settle: the gateway's answer ──────────────────────────────────────────────────────────────────────────────────────

create or replace function public.settle_sandbox_payment(
  p_payment_id uuid,
  p_buyer_id uuid,
  p_outcome text,
  p_reference text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay record;
begin
  select p.id, p.buyer_id, p.provider, p.status, p.method into pay
  from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if pay.provider is distinct from 'sandbox' then
    raise exception 'This payment is not made through the payment gateway' using errcode = '23514';
  end if;
  if pay.buyer_id is distinct from p_buyer_id then
    raise exception 'You can only pay for your own order' using errcode = '42501';
  end if;
  if pay.status is distinct from 'processing' then
    raise exception 'This payment is not waiting for the gateway (it is %)', pay.status using errcode = '23514';
  end if;
  if p_outcome not in ('successful', 'failed', 'processing') then
    raise exception 'Unknown outcome' using errcode = '22023';
  end if;

  if p_outcome = 'processing' then
    -- The gateway has not answered yet; the buyer can check again (POST /sandbox/check).
    insert into public.payment_transactions (payment_id, event_type, payload)
    values (p_payment_id, 'sandbox_pending', jsonb_build_object('method', pay.method));
    return;
  end if;

  update public.payments
  set status = p_outcome::public.payment_status,
      provider_transaction_ref = case when p_outcome = 'successful' then p_reference else provider_transaction_ref end
  where id = p_payment_id;

  insert into public.payment_transactions (payment_id, event_type, payload)
  values (
    p_payment_id,
    case p_outcome when 'successful' then 'sandbox_captured' else 'sandbox_declined' end,
    case p_outcome
      when 'successful' then jsonb_build_object('method', pay.method, 'reference', p_reference)
      else jsonb_build_object('method', pay.method, 'reason', p_reason)
    end
  );
end;
$$;

revoke execute on function public.start_sandbox_payment(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.settle_sandbox_payment(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.start_sandbox_payment(uuid, uuid, text, text, text) to service_role;
grant execute on function public.settle_sandbox_payment(uuid, uuid, text, text, text) to service_role;

-- A sandbox payment's own events are written above (with the reason and the reference), so the seller-decision event
-- trigger no longer fires for it. Cash on delivery keeps the old events.
drop trigger record_payment_event on public.payments;
create trigger record_payment_event
  after update of status on public.payments
  for each row
  when (new.status is distinct from old.status and new.status in ('successful', 'failed') and new.provider is distinct from 'sandbox')
  execute function public.record_payment_event();

-- ── a seller does not decide a sandbox payment ────────────────────────────────────────────────────────────────────────

create or replace function public.guard_sandbox_payment_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Same scope as the other payment guards: bound for a signed-in user, not for the backend's gateway functions.
  if current_user <> 'authenticated' then
    return new;
  end if;
  if old.provider = 'sandbox' and new.status is distinct from old.status then
    raise exception 'A payment through the payment gateway is settled by the gateway, not by the seller' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_sandbox_payment_update() from public, anon, authenticated;

create trigger b_guard_sandbox_payment_update
  before update on public.payments
  for each row execute function public.guard_sandbox_payment_update();

-- ── seller accepts first: no confirming an order whose sandbox payment is not paid ────────────────────────────────────

create or replace function public.check_sandbox_payment_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  latest record;
begin
  -- Runs as the owner so it reads the payment whoever confirms. The latest payment decides: after a decline the buyer
  -- may open a new one, and an order with no payment at all (cash on delivery that could not start) is unchanged.
  select p.provider, p.status into latest
  from public.payments p where p.order_id = new.id order by p.created_at desc limit 1;
  if found and latest.provider = 'sandbox' and latest.status is distinct from 'successful' then
    raise exception 'The buyer has not completed the payment for this order yet' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_sandbox_payment_on_confirm() from public, anon, authenticated;

create trigger b_check_sandbox_payment_on_confirm
  before update of status on public.orders
  for each row
  when (old.status = 'pending' and new.status = 'confirmed')
  execute function public.check_sandbox_payment_on_confirm();

-- ── an order that ends unfulfilled settles its sandbox payment ────────────────────────────────────────────────────────

create or replace function public.settle_sandbox_payment_on_order_end()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay record;
begin
  for pay in
    select p.id, p.status from public.payments p
    where p.order_id = new.id and p.provider = 'sandbox' and p.status in ('pending', 'processing', 'successful')
  loop
    if pay.status = 'successful' then
      update public.payments set status = 'refunded' where id = pay.id;
      insert into public.payment_transactions (payment_id, event_type, payload)
      values (pay.id, 'sandbox_refunded', jsonb_build_object('order_status', new.status));
    else
      update public.payments set status = 'cancelled' where id = pay.id;
      insert into public.payment_transactions (payment_id, event_type, payload)
      values (pay.id, 'sandbox_cancelled', jsonb_build_object('order_status', new.status));
    end if;
  end loop;
  return null;
end;
$$;

revoke execute on function public.settle_sandbox_payment_on_order_end() from public, anon, authenticated;

create trigger settle_sandbox_payment_on_order_end
  after update of status on public.orders
  for each row
  when (
    new.status is distinct from old.status
    and new.status in ('cancelled', 'rejected', 'expired', 'payment_failed', 'refunded')
  )
  execute function public.settle_sandbox_payment_on_order_end();
