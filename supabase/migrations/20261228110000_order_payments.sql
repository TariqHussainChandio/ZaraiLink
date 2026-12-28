-- Plan O3: payments (docs/plan-orders-o3.md).
--   * `awaiting_payment`: an online order is the buyer's alone until it is paid, and expires after 30 minutes (D22);
--   * the buyer may change the method while nothing is paid;
--   * a one-time code allows five wrong tries and lasts 10 minutes.
-- No money is held (BR-11) and no card number or code is stored (BR-14).

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. When the seller received the order
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.orders add column submitted_at timestamptz;
-- Without the triggers: an old order was submitted when it was placed, and nobody is to be told so again.
alter table public.orders disable trigger user;
update public.orders set submitted_at = created_at;
alter table public.orders enable trigger user;

create or replace function public.reset_order_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    new.status_reason := null;
    new.dispatched_at := null;
    new.delivered_at := null;
    new.received_at := null;
    new.disputed_at := null;
    new.submitted_at := null;
  end if;
  if new.status <> 'awaiting_payment' then
    new.submitted_at := coalesce(new.submitted_at, new.created_at);
  end if;
  return new;
end;
$$;

create or replace function public.stamp_order_times()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'pending' and old.status = 'awaiting_payment' then
    new.submitted_at := now();
  elsif new.status = 'dispatched' then
    new.dispatched_at := now();
  elsif new.status in ('delivered', 'completed') then
    new.delivered_at := coalesce(new.delivered_at, now());
  elsif new.status = 'disputed' then
    new.disputed_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The seller does not see an order before it is theirs. Lines, history and payments read `orders` inside their own
--    policies, so this covers them too.
-- ---------------------------------------------------------------------------------------------------------------------
alter policy "orders_select_participants" on public.orders
  using (
    buyer_id = (select auth.uid())
    or (seller_id = (select auth.uid()) and submitted_at is not null)
    or (select public.is_admin())
  );

-- An admin's cancellation reaches an unpaid order too: the policy of 20261023080000 with that status added.
alter policy "orders_update_participants" on public.orders
  using (
    ((buyer_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((seller_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((select public.is_admin_aal2()) and (status = 'disputed'::public.order_status))
    or ((select public.is_admin_aal2()) and (status = any (array['awaiting_payment'::public.order_status, 'pending'::public.order_status,
        'confirmed'::public.order_status, 'processing'::public.order_status, 'ready'::public.order_status])))
  )
  with check (
    ((buyer_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((seller_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((select public.is_admin_aal2()) and (status = any (array['refunded'::public.order_status, 'completed'::public.order_status])))
    or ((select public.is_admin_aal2()) and (status = 'cancelled'::public.order_status))
  );

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Placing an order
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.guard_orders_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if (select public.caller_role()) is distinct from 'farmer'
     and (select public.caller_role()) is distinct from 'buyer'
     and (select public.caller_role()) is distinct from 'dealer' then
    raise exception 'Only farmers, buyers and dealers can buy on the marketplace' using errcode = '42501';
  end if;
  if new.seller_id = new.buyer_id then
    raise exception 'You cannot buy from yourself' using errcode = '23514';
  end if;
  if not public.is_seller_role(new.seller_id) then
    raise exception 'That user does not sell on the marketplace' using errcode = '23514';
  end if;
  if new.delivery_charge < 0 then
    raise exception 'The delivery charge cannot be negative' using errcode = '23514';
  end if;

  -- btrim alone strips only spaces; a line of tabs or newlines is just as empty.
  new.contact_phone := nullif(btrim(new.contact_phone, E' \t\r\n'), '');
  new.buyer_note := nullif(btrim(new.buyer_note, E' \t\r\n'), '');
  if new.contact_phone is null then
    raise exception 'A contact phone number is required' using errcode = '23514';
  end if;
  -- E.164, as the API sends it: something the seller can dial.
  if new.contact_phone !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'The contact phone number must be in international form, like +923001234567' using errcode = '23514';
  end if;

  if new.fulfilment = 'pickup' then
    new.delivery_address := null;
    new.delivery_city := null;
    new.delivery_charge := 0;
  else
    new.delivery_address := nullif(btrim(new.delivery_address, E' \t\r\n'), '');
    new.delivery_city := nullif(btrim(new.delivery_city, E' \t\r\n'), '');
    if new.delivery_address is null or new.delivery_city is null then
      raise exception 'A delivery address and city are required' using errcode = '23514';
    end if;
    -- D23: whatever the client sent, the seller's charge is what the order carries.
    new.delivery_charge :=
      coalesce((select p.delivery_charge from public.profiles_public p where p.id = new.seller_id), 0);
  end if;

  -- A new order is unpriced and placed now (the expiry counts from here). It waits either for the seller or, when it
  -- is to be paid online, for the payment.
  if new.status is distinct from 'awaiting_payment' then
    new.status := 'pending';
  end if;
  -- The legacy marker below is the migration's alone: a buyer setting it would skip the stock cut at dispatch.
  new.stock_cut_at_confirm := false;
  new.admin_action_reason := null;
  new.product_subtotal := 0;
  new.created_at := now();
  return new;
end;
$$;

create or replace function public.place_orders(
  p_items jsonb,
  p_details jsonb,
  p_checkout_key text default null,
  p_expected_totals jsonb default null
)
returns setof public.orders
language plpgsql
set search_path = ''
as $$
declare
  buyer uuid := (select auth.uid());
  missing uuid;
  seller record;
  new_order uuid;
  placed uuid[] := '{}';
  first_status public.order_status;
begin
  if buyer is null then
    raise exception 'Sign in to place an order' using errcode = '42501';
  end if;

  if p_checkout_key is not null then
    -- Two retries arriving together: the second waits here, then finds the first one's orders.
    perform pg_advisory_xact_lock(hashtextextended(buyer::text || p_checkout_key, 0));
    return query
      select * from public.orders o where o.buyer_id = buyer and o.checkout_key = p_checkout_key order by o.order_number;
    if found then
      return;
    end if;
  end if;

  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'The cart is empty' using errcode = '23514';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(listing_id uuid, quantity numeric)
    where x.listing_id is null or x.quantity is null or x.quantity <= 0
  ) then
    raise exception 'The quantity must be more than zero' using errcode = '23514';
  end if;

  select x.listing_id into missing
  from jsonb_to_recordset(p_items) as x(listing_id uuid, quantity numeric)
  left join public.listings l on l.id = x.listing_id and l.status = 'active'
  where l.id is null
  limit 1;
  if missing is not null then
    raise exception '%', missing using errcode = 'ZL001';
  end if;

  for seller in
    select distinct l.owner_id as id
    from jsonb_to_recordset(p_items) as x(listing_id uuid, quantity numeric)
    join public.listings l on l.id = x.listing_id
    order by 1
  loop
    -- D27: each seller's order is paid its own way; an online one waits for the money before the seller gets it.
    first_status := case
      when p_details -> 'payment_methods' ->> seller.id::text in ('jazzcash', 'easypaisa', 'card')
        then 'awaiting_payment'::public.order_status
      else 'pending'::public.order_status
    end;
    insert into public.orders (
      buyer_id, seller_id, status, fulfilment, delivery_address, delivery_city, contact_phone, buyer_note, checkout_key
    )
    values (
      buyer, seller.id, first_status, coalesce(p_details ->> 'fulfilment', 'delivery'),
      p_details ->> 'delivery_address', p_details ->> 'delivery_city', p_details ->> 'contact_phone',
      p_details ->> 'buyer_note', p_checkout_key
    )
    returning id into new_order;

    -- One line per listing (order_items_order_listing_uidx); the price is set by the guard.
    insert into public.order_items (order_id, listing_id, quantity, unit_price)
    select new_order, x.listing_id, sum(x.quantity), 0
    from jsonb_to_recordset(p_items) as x(listing_id uuid, quantity numeric)
    join public.listings l on l.id = x.listing_id
    where l.owner_id = seller.id
    group by x.listing_id;

    if p_expected_totals is not null and (p_expected_totals ->> seller.id::text)::numeric is distinct from
       (select o.total from public.orders o where o.id = new_order) then
      raise exception 'A price or delivery charge changed' using errcode = 'ZL002';
    end if;
    placed := placed || new_order;
  end loop;

  return query select * from public.orders o where o.id = any (placed) order by o.order_number;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Who is told what
-- ---------------------------------------------------------------------------------------------------------------------
drop trigger notify_new_order on public.orders;
create trigger notify_new_order
  after insert on public.orders
  for each row
  when (new.submitted_at is not null)
  execute function public.notify_new_order();
create trigger notify_submitted_order
  after update on public.orders
  for each row
  when (old.submitted_at is null and new.submitted_at is not null)
  execute function public.notify_new_order();

create or replace function public.notify_order_status_changed()
returns trigger
language plpgsql
security definer -- writes notifications no client may (20260827080100)
set search_path = public, pg_temp
as $$
begin
  -- Payment arriving is told as "new order" to the seller and "payment received" to the buyer.
  if old.status = 'awaiting_payment' and new.status = 'pending' then
    return new;
  end if;
  perform public.create_notification(new.buyer_id, 'order_status_changed', jsonb_build_object('order_id', new.id, 'status', new.status));
  if new.submitted_at is not null then
    perform public.create_notification(new.seller_id, 'order_status_changed', jsonb_build_object('order_id', new.id, 'status', new.status));
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Status moves and deadlines
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.guard_orders_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null or current_user <> 'authenticated' then
    return new;
  end if;

  -- `total` is generated (BR-09), computed after BEFORE triggers run, and protected through the columns it is made of.
  if (to_jsonb(new) - 'status' - 'updated_at' - 'total' - 'admin_action_reason' - 'status_reason') is distinct from
     (to_jsonb(old) - 'status' - 'updated_at' - 'total' - 'admin_action_reason' - 'status_reason') then
    raise exception 'Only the order status can be changed' using errcode = '42501';
  end if;

  if new.admin_action_reason is distinct from old.admin_action_reason then
    if not (select public.is_admin_aal2()) then
      raise exception 'Only an admin with a second factor can give an administrative reason' using errcode = '42501';
    end if;
    if new.status is not distinct from old.status then
      raise exception 'An administrative reason is given with the action it explains' using errcode = '23514';
    end if;
  end if;

  if new.status is not distinct from old.status then
    if new.status_reason is distinct from old.status_reason then
      raise exception 'A reason is given with the action it explains' using errcode = '23514';
    end if;
    return new;
  end if;

  -- Resolving a dispute is an admin write (BR-15), and both parties read why it ended as it did.
  if old.status = 'disputed' then
    if not (select public.is_admin_aal2()) then
      raise exception 'Only an admin with a second factor can resolve a disputed order' using errcode = '42501';
    end if;
    if new.status not in ('refunded', 'completed') then
      raise exception 'A disputed order can only be refunded or completed' using errcode = '23514';
    end if;
    new.admin_action_reason := nullif(btrim(new.admin_action_reason), '');
    if new.admin_action_reason is null then
      raise exception 'Settling a dispute needs a reason' using errcode = '23514';
    end if;
    new.status_reason := old.status_reason; -- the buyer's complaint stays on record
    return new;
  end if;

  -- The admin's cancellation (SRDS §14): before dispatch only, never without a reason.
  if new.status = 'cancelled' and old.status in ('awaiting_payment', 'pending', 'confirmed', 'processing', 'ready')
     and caller not in (old.buyer_id, old.seller_id) and (select public.is_admin_aal2()) then
    new.admin_action_reason := nullif(btrim(new.admin_action_reason), '');
    if new.admin_action_reason is null then
      raise exception 'An admin cancellation needs a reason' using errcode = '23514';
    end if;
    new.status_reason := old.status_reason;
    return new;
  end if;

  if caller not in (old.buyer_id, old.seller_id) then
    raise exception 'Only a participant can make this change to an order' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from (values
      ('awaiting_payment', 'cancelled'),
      ('pending', 'confirmed'), ('pending', 'rejected'), ('pending', 'cancelled'),
      ('confirmed', 'processing'), ('confirmed', 'cancelled'),
      ('processing', 'ready'), ('processing', 'cancelled'),
      ('ready', 'dispatched'), ('ready', 'cancelled'),
      ('dispatched', 'disputed'), ('delivered', 'disputed'), ('completed', 'disputed')
    ) as allowed (from_status, to_status)
    where allowed.from_status = old.status::text and allowed.to_status = new.status::text
  ) then
    raise exception 'Cannot move an order from % to %', old.status, new.status using errcode = '23514';
  end if;

  if old.status = 'awaiting_payment' and caller <> old.buyer_id then
    raise exception 'Only the buyer can cancel an order that is not paid yet' using errcode = '42501';
  end if;
  if new.status in ('confirmed', 'rejected', 'processing', 'ready', 'dispatched') and caller <> old.seller_id then
    raise exception 'Only the seller can make this change to an order' using errcode = '42501';
  end if;
  if new.status = 'disputed' and caller <> old.buyer_id then
    raise exception 'Only the buyer can make this change to an order' using errcode = '42501';
  end if;
  -- Once the seller has started on it, the buyer no longer cancels alone; they message the seller.
  if new.status = 'cancelled' and caller = old.buyer_id and old.status not in ('awaiting_payment', 'pending', 'confirmed') then
    raise exception 'Only the seller can cancel an order that is being prepared' using errcode = '42501';
  end if;

  -- The job runs every few minutes, so the deadline is also held here.
  if new.status = 'confirmed' and coalesce(old.submitted_at, old.created_at) <= now() - interval '48 hours' then
    raise exception 'This order has expired' using errcode = '23514';
  end if;

  if new.status = 'disputed' then
    if old.disputed_at is not null then
      raise exception 'This order has already had its dispute' using errcode = '23514';
    end if;
    -- 7 days: from dispatch to say "not received", from delivery to say something is wrong.
    if coalesce(old.delivered_at, old.dispatched_at, old.updated_at) <= now() - interval '7 days' then
      raise exception 'The time to report a problem with this order has passed' using errcode = '23514';
    end if;
  end if;

  if new.status in ('rejected', 'cancelled', 'disputed') then
    new.status_reason := nullif(btrim(new.status_reason, E' \t\r\n'), '');
    -- The other side is owed an explanation, except for a buyer withdrawing an order nobody has accepted yet.
    if new.status_reason is null and not (
      new.status = 'cancelled' and caller = old.buyer_id and old.status in ('awaiting_payment', 'pending')
    ) then
      raise exception 'A reason is required' using errcode = '23514';
    end if;
  elsif new.status_reason is distinct from old.status_reason then
    raise exception 'This change takes no reason' using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.deadline_at(o public.orders)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case o.status::text
           when 'awaiting_payment' then o.created_at + interval '30 minutes'  -- the buyer pays
           when 'pending' then coalesce(o.submitted_at, o.created_at) + interval '48 hours'  -- the seller answers
           when 'delivered' then o.delivered_at + interval '3 days'  -- completes by itself, if paid
         end;
$$;

create or replace function public.run_order_deadlines()
returns void
language sql
set search_path = public, pg_temp
as $$
  update public.orders set status = 'expired'
   where (status = 'awaiting_payment' and created_at <= now() - interval '30 minutes')
      or (status = 'pending' and coalesce(submitted_at, created_at) <= now() - interval '48 hours');
  update public.orders o set status = 'completed'
   where o.status = 'delivered' and o.delivered_at <= now() - interval '3 days'
     and exists (select 1 from public.payments p where p.order_id = o.id and p.status = 'successful');
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Payments of an unpaid order
-- ---------------------------------------------------------------------------------------------------------------------
-- Refuses anything more on an order whose 30 minutes are over but which the job has not reached yet.
create function public.assert_order_payable(p_order_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders;
begin
  select * into the_order from public.orders where id = p_order_id;
  if the_order.status not in ('awaiting_payment', 'pending', 'confirmed') then
    raise exception 'An order that is % cannot be paid', the_order.status using errcode = '23514';
  end if;
  if the_order.status = 'awaiting_payment' and the_order.created_at <= now() - interval '30 minutes' then
    raise exception 'The time to pay for this order has passed' using errcode = '23514';
  end if;
end;
$$;
-- Called by the insert guard, which runs as the signed-in buyer.
revoke execute on function public.assert_order_payable(uuid) from public, anon;
grant execute on function public.assert_order_payable(uuid) to authenticated, service_role;

create or replace function public.guard_payments_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  the_order record;
begin
  if caller is null or current_user <> 'authenticated' then
    return new;
  end if;

  -- Locked: the seller's accept and this insert take turns, so an online payment cannot slip onto an accepted order.
  select o.buyer_id, o.total into the_order from public.orders o where o.id = new.order_id for update;
  if the_order.buyer_id is distinct from caller or new.buyer_id is distinct from caller then
    raise exception 'You can only pay for your own order' using errcode = '42501';
  end if;
  perform public.assert_order_payable(new.order_id);
  if new.method in ('jazzcash', 'easypaisa', 'card')
     and (select o.status from public.orders o where o.id = new.order_id) = 'confirmed' then
    raise exception 'An accepted order can only be paid in cash' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.payments p where p.order_id = new.order_id and p.status not in ('failed', 'cancelled')
  ) then
    raise exception 'This order already has a payment' using errcode = '23505';
  end if;

  -- BR-11: a plain record of what the order costs, opened as pending; the seller decides it. Everything that is
  -- bookkeeping is set here, not by the caller.
  new.buyer_id := caller;
  new.amount := the_order.total;
  new.status := 'pending';
  new.currency := 'PKR';
  -- Who settles it follows from how it is paid: a buyer cannot open a gateway method the seller could mark by hand.
  new.provider := case when new.method in ('jazzcash', 'easypaisa', 'card') then 'sandbox' else 'manual' end;
  new.provider_transaction_ref := null;
  new.created_at := now();
  return new;
end;
$$;

-- An unpaid order goes to the seller once it is paid online, or once the buyer chooses to pay cash instead.
create function public.submit_paid_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.method = 'cod' or new.status = 'successful' then
    update public.orders set status = 'pending' where id = new.order_id and status = 'awaiting_payment';
  end if;
  return null;
end;
$$;
revoke execute on function public.submit_paid_order() from public, anon, authenticated;
create trigger submit_paid_order
  after insert or update of status on public.payments
  for each row execute function public.submit_paid_order();

create function public.change_payment_method(p_order_id uuid, p_method text)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders;
  old_payment record;
  new_payment public.payments;
begin
  select * into the_order from public.orders where id = p_order_id for update;
  if the_order.buyer_id is distinct from (select auth.uid()) or (select public.is_suspended())
     or not (select public.is_account_approved()) then
    raise exception 'Only the buyer can change how this order is paid' using errcode = '42501';
  end if;
  if p_method not in ('cod', 'jazzcash', 'easypaisa', 'card') then
    raise exception 'Unknown payment method' using errcode = '22023';
  end if;
  perform public.assert_order_payable(p_order_id);
  -- The seller accepts an online order only once it is paid. Chosen after that, nothing would make the buyer pay, and the
  -- seller cannot record cash on a gateway payment.
  if p_method <> 'cod' and the_order.status = 'confirmed' then
    raise exception 'An accepted order can only be paid in cash' using errcode = '23514';
  end if;
  if exists (select 1 from public.payments p where p.order_id = p_order_id and p.status in ('successful', 'refunded')) then
    raise exception 'This order has already been paid' using errcode = '23514';
  end if;

  for old_payment in
    update public.payments set status = 'cancelled'
     where order_id = p_order_id and status in ('pending', 'processing')
    returning id, provider
  loop
    if old_payment.provider = 'sandbox' then
      insert into public.payment_transactions (payment_id, event_type, payload)
      values (old_payment.id, 'sandbox_cancelled', jsonb_build_object('reason', 'method_changed'));
    end if;
  end loop;

  insert into public.payments (order_id, buyer_id, amount, method, provider, status)
  values (
    p_order_id, the_order.buyer_id, the_order.total, p_method,
    case when p_method = 'cod' then 'manual' else 'sandbox' end, 'pending'
  )
  returning * into new_payment;
  return new_payment;
end;
$$;
revoke execute on function public.change_payment_method(uuid, text) from public, anon;
grant execute on function public.change_payment_method(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. The one-time code
-- ---------------------------------------------------------------------------------------------------------------------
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
  perform public.assert_order_payable(pay.order_id);
  if p_scenario not in ('success', 'declined', 'insufficient_funds', 'timeout') then
    raise exception 'Unknown scenario' using errcode = '22023';
  end if;

  update public.payments set status = 'processing' where id = p_payment_id and status = 'pending';
  insert into public.payment_transactions (payment_id, event_type, payload)
  values (p_payment_id, 'sandbox_authorised', jsonb_build_object('channel', p_channel, 'last4', p_last4, 'scenario', p_scenario));
end;
$$;

-- A code is good for 10 minutes. A payment the gateway has not answered yet is past the code and is not timed by it.
create function public.sandbox_code_expired(p_payment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select t.event_type = 'sandbox_authorised' and t.created_at <= now() - interval '10 minutes'
    from public.payment_transactions t
    where t.payment_id = p_payment_id and t.event_type in ('sandbox_authorised', 'sandbox_pending')
    -- A pending answer always follows its authorisation; the id order settles two written in one transaction.
    order by t.created_at desc, (t.event_type = 'sandbox_pending') desc
    limit 1
  ), false);
$$;
revoke execute on function public.sandbox_code_expired(uuid) from public, anon, authenticated;
grant execute on function public.sandbox_code_expired(uuid) to service_role;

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
  select p.id, p.buyer_id, p.provider, p.status, p.method, p.order_id into pay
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
  if public.sandbox_code_expired(p_payment_id) then
    raise exception 'The code has expired. Send a new one.' using errcode = '23514';
  end if;
  perform public.assert_order_payable(pay.order_id);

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

-- Counts a wrong code and returns the tries left; the fifth fails the payment. Counted per payment, so sending a new
-- code does not give five more.
create function public.record_sandbox_wrong_code(p_payment_id uuid, p_buyer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay record;
  wrong integer;
begin
  select p.id, p.buyer_id, p.provider, p.status, p.method into pay
  from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if pay.provider is distinct from 'sandbox' or pay.buyer_id is distinct from p_buyer_id then
    raise exception 'You can only pay for your own order' using errcode = '42501';
  end if;
  if pay.status is distinct from 'processing' then
    raise exception 'This payment is not waiting for a code (it is %)', pay.status using errcode = '23514';
  end if;

  insert into public.payment_transactions (payment_id, event_type, payload)
  values (p_payment_id, 'sandbox_wrong_code', '{}'::jsonb);
  select count(*) into wrong from public.payment_transactions t
   where t.payment_id = p_payment_id and t.event_type = 'sandbox_wrong_code';

  if wrong >= 5 then
    update public.payments set status = 'failed' where id = p_payment_id;
    insert into public.payment_transactions (payment_id, event_type, payload)
    values (p_payment_id, 'sandbox_declined', jsonb_build_object('method', pay.method, 'reason', 'too_many_attempts'));
  end if;
  return greatest(5 - wrong, 0);
end;
$$;
revoke execute on function public.record_sandbox_wrong_code(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_sandbox_wrong_code(uuid, uuid) to service_role;

-- An online order gets its lines while it awaits payment; otherwise unchanged (20261227080000).
create or replace function public.guard_order_items_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  the_order record;
  listing_price numeric;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  select o.buyer_id, o.seller_id, o.status, o.created_at into the_order from public.orders o where o.id = new.order_id;
  if the_order.buyer_id is distinct from (select auth.uid()) then
    raise exception 'Items can only be added to your own order' using errcode = '42501';
  end if;
  if the_order.status not in ('pending', 'awaiting_payment') then
    raise exception 'Items can only be added to a new order' using errcode = '23514';
  end if;
  -- A payment is opened for the order's total at that moment (BR-11), so the order stops changing once one exists.
  if exists (
    select 1 from public.payments p where p.order_id = new.order_id and p.status not in ('failed', 'cancelled')
  ) then
    raise exception 'Items cannot be added once the order has a payment' using errcode = '23514';
  end if;
  -- created_at is the placing transaction's time (guard_orders_insert), so this is "in the same transaction": a line
  -- cannot be slipped into an order the seller is already looking at.
  if the_order.created_at <> now() then
    raise exception 'Items are added only while the order is being placed' using errcode = '23514';
  end if;
  if new.quantity <= 0 then
    raise exception 'The quantity must be more than zero' using errcode = '23514';
  end if;

  select l.price into listing_price
  from public.listings l
  where l.id = new.listing_id and l.status = 'active' and l.owner_id = the_order.seller_id;
  if listing_price is null then
    raise exception 'That listing is not available from this seller' using errcode = '23514';
  end if;

  new.unit_price := listing_price;
  new.created_at := now();
  return new;
end;
$$;
