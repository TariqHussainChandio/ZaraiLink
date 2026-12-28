-- O2: the complete order status cycle (docs/plan-orders-o2.md).
--
-- An order can always be finished. Every move has one owner, a reason where the other side needs one, and a deadline
-- where silence would leave it open for ever. Stock is reserved when the seller accepts (D26).

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.orders
  -- Why a participant rejected, cancelled or disputed. The admin's reasons stay in admin_action_reason.
  add column status_reason text constraint orders_status_reason_length check (char_length(status_reason) <= 500),
  add column dispatched_at timestamptz,
  add column delivered_at timestamptz,
  -- The buyer's own confirmation that the goods arrived; an unpaid order waits for the cash after it.
  add column received_at timestamptz,
  -- One dispute per order, so it cannot loop.
  add column disputed_at timestamptz;

-- Windows of orders already under way count from today, so nothing completes or closes the moment this runs.
update public.orders set dispatched_at = now() where status = 'dispatched';
update public.orders set delivered_at = now() where status in ('completed', 'disputed');
update public.orders set disputed_at = now() where status = 'disputed';

create index orders_open_deadlines_idx on public.orders (status, created_at, delivered_at)
  where status in ('pending', 'delivered');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The dates are the database's alone
-- ---------------------------------------------------------------------------------------------------------------------
create function public.reset_order_lifecycle()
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
  end if;
  return new;
end;
$$;
revoke execute on function public.reset_order_lifecycle() from public, anon, authenticated;
create trigger b_reset_order_lifecycle before insert on public.orders
  for each row execute function public.reset_order_lifecycle();

-- Runs after guard_orders_update (trigger names order), which has already refused a client that set a date itself.
create function public.stamp_order_times()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'dispatched' then
    new.dispatched_at := now();
  elsif new.status in ('delivered', 'completed') then
    new.delivered_at := coalesce(new.delivered_at, now());
  elsif new.status = 'disputed' then
    new.disputed_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_order_times() from public, anon, authenticated;
create trigger b_stamp_order_times before update of status on public.orders
  for each row when (new.status is distinct from old.status) execute function public.stamp_order_times();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Who may make which move by updating the row. `delivered` and `completed` are not here: they go through
--    mark_delivered and confirm_receipt (section 4), which decide them together with the money.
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
  if new.status = 'cancelled' and old.status in ('pending', 'confirmed', 'processing', 'ready')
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

  if new.status in ('confirmed', 'rejected', 'processing', 'ready', 'dispatched') and caller <> old.seller_id then
    raise exception 'Only the seller can make this change to an order' using errcode = '42501';
  end if;
  if new.status = 'disputed' and caller <> old.buyer_id then
    raise exception 'Only the buyer can make this change to an order' using errcode = '42501';
  end if;
  -- Once the seller has started on it, the buyer no longer cancels alone; they message the seller.
  if new.status = 'cancelled' and caller = old.buyer_id and old.status not in ('pending', 'confirmed') then
    raise exception 'Only the seller can cancel an order that is being prepared' using errcode = '42501';
  end if;

  -- The job runs every few minutes, so the deadline is also held here.
  if new.status = 'confirmed' and old.created_at <= now() - interval '48 hours' then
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
    if new.status_reason is null and not (new.status = 'cancelled' and caller = old.buyer_id and old.status = 'pending') then
      raise exception 'A reason is required' using errcode = '23514';
    end if;
  elsif new.status_reason is distinct from old.status_reason then
    raise exception 'This change takes no reason' using errcode = '23514';
  end if;

  return new;
end;
$$;
revoke execute on function public.guard_orders_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Delivery and receipt
-- ---------------------------------------------------------------------------------------------------------------------
create function public.order_is_paid(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.payments p where p.order_id = p_order_id and p.status = 'successful');
$$;
revoke execute on function public.order_is_paid(uuid) from public, anon, authenticated;

-- A cash order whose buyer never picked a method still needs a payment row for the seller to record the cash on.
create function public.ensure_cash_payment(p_order_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.payments (order_id, buyer_id, amount, method, provider, status)
  select o.id, o.buyer_id, o.total, 'cod', 'manual', 'pending'
    from public.orders o
   where o.id = p_order_id
     and not exists (select 1 from public.payments p  -- the rows payments_one_open_per_order counts
                      where p.order_id = o.id and p.status not in ('failed', 'cancelled'));
$$;
revoke execute on function public.ensure_cash_payment(uuid) from public, anon, authenticated;

-- The seller hands the goods over, saying whether the cash came with it. Definer, because the status and the payment
-- change together; it therefore makes the checks row-level security would have made.
create function public.mark_delivered(p_order_id uuid, p_cash_collected boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders;
begin
  select * into the_order from public.orders where id = p_order_id for update;
  if the_order.seller_id is distinct from (select auth.uid()) or (select public.is_suspended())
     or not (select public.is_account_approved()) then
    raise exception 'Only the seller can mark this order delivered' using errcode = '42501';
  end if;
  if the_order.status <> 'dispatched' then
    raise exception 'Only a dispatched order can be marked delivered' using errcode = '23514';
  end if;

  if not public.order_is_paid(p_order_id) then
    -- Whatever online attempt was still open is over: an order handed over unpaid is paid in cash. An old bank transfer
    -- is not an online attempt, the money may be on its way, so it gives way only to cash the seller says they took.
    update public.payments set status = 'cancelled'
     where order_id = p_order_id and method <> 'cod' and (method <> 'bank_transfer' or p_cash_collected)
       and status in ('pending', 'processing');
    perform public.ensure_cash_payment(p_order_id);
    if p_cash_collected then
      update public.payments set status = 'successful'
       where order_id = p_order_id and method = 'cod' and status in ('pending', 'processing');
    end if;
  end if;

  update public.orders set status = 'delivered' where id = p_order_id;
end;
$$;
revoke execute on function public.mark_delivered(uuid, boolean) from public, anon;
grant execute on function public.mark_delivered(uuid, boolean) to authenticated;

-- The buyer says the goods arrived: a paid order is finished, an unpaid one waits for the cash (D24).
create function public.confirm_receipt(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders;
begin
  select * into the_order from public.orders where id = p_order_id for update;
  if the_order.buyer_id is distinct from (select auth.uid()) or (select public.is_suspended())
     or not (select public.is_account_approved()) then
    raise exception 'Only the buyer can confirm receipt of this order' using errcode = '42501';
  end if;
  if the_order.status not in ('dispatched', 'delivered') or the_order.received_at is not null then
    raise exception 'This order is not waiting for your confirmation' using errcode = '23514';
  end if;

  if public.order_is_paid(p_order_id) then
    update public.orders set received_at = now(), status = 'completed' where id = p_order_id;
  else
    -- As in mark_delivered: goods handed over unpaid are paid in cash, unless a bank transfer is still awaited.
    update public.payments set status = 'cancelled'
     where order_id = p_order_id and method not in ('cod', 'bank_transfer') and status in ('pending', 'processing');
    perform public.ensure_cash_payment(p_order_id);
    update public.orders set received_at = now(), status = 'delivered' where id = p_order_id;
  end if;
end;
$$;
revoke execute on function public.confirm_receipt(uuid) from public, anon;
grant execute on function public.confirm_receipt(uuid) to authenticated;

create function public.complete_received_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders set status = 'completed'
   where id = new.order_id and status = 'delivered' and received_at is not null;
  return null;
end;
$$;
revoke execute on function public.complete_received_order() from public, anon, authenticated;
create trigger complete_received_order after update of status on public.payments
  for each row when (new.status = 'successful' and old.status is distinct from new.status)
  execute function public.complete_received_order();

-- Cash on delivery is recorded once the goods are with the buyer, never before, and it is never "failed": it stays
-- pending until the cash arrives. Everything else is guard_payments_update as it was (20260927100000).
create or replace function public.guard_payments_update()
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

  if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    raise exception 'Only status may be updated on an existing payment' using errcode = '42501';
  end if;
  if new.status is not distinct from old.status then
    return new;
  end if;

  select o.seller_id, o.status into the_order from public.orders o where o.id = old.order_id;
  if caller is distinct from the_order.seller_id then
    raise exception 'Only the seller can decide a payment' using errcode = '42501';
  end if;
  if old.status not in ('pending', 'processing') or new.status not in ('successful', 'failed') then
    raise exception 'Cannot move a payment from % to %', old.status, new.status using errcode = '23514';
  end if;
  if the_order.status in ('cancelled', 'rejected', 'expired') then
    raise exception 'A payment on a % order cannot be decided', the_order.status using errcode = '23514';
  end if;
  if old.method = 'cod' and (new.status <> 'successful' or the_order.status not in ('delivered', 'completed', 'disputed'))
  then
    raise exception 'Cash on delivery is recorded as received once the order is delivered' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_payments_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Deadlines
-- ---------------------------------------------------------------------------------------------------------------------
-- Computed fields, so the app shows the same dates the rules above enforce (PostgREST selects them like columns).
create function public.deadline_at(o public.orders)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case o.status::text
           when 'pending' then o.created_at + interval '48 hours'    -- the seller answers
           when 'delivered' then o.delivered_at + interval '3 days'  -- completes by itself, if paid
         end;
$$;
revoke execute on function public.deadline_at(public.orders) from public, anon;
grant execute on function public.deadline_at(public.orders) to authenticated;

create function public.dispute_until(o public.orders)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case
           when o.disputed_at is null and o.status::text in ('dispatched', 'delivered', 'completed')
             then coalesce(o.delivered_at, o.dispatched_at, o.updated_at) + interval '7 days'
         end;
$$;
revoke execute on function public.dispute_until(public.orders) from public, anon;
grant execute on function public.dispute_until(public.orders) to authenticated;

-- Nothing expires or completes only because somebody happened to read it.
create function public.run_order_deadlines()
returns void
language sql
set search_path = public, pg_temp
as $$
  update public.orders set status = 'expired'
   where status = 'pending' and created_at <= now() - interval '48 hours';
  update public.orders o set status = 'completed'
   where o.status = 'delivered' and o.delivered_at <= now() - interval '3 days'
     and exists (select 1 from public.payments p where p.order_id = o.id and p.status = 'successful');
$$;
revoke execute on function public.run_order_deadlines() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('order-deadlines', '*/5 * * * *', 'select public.run_order_deadlines()');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Reservation (D26): stock promised to an accepted order is not offered again
-- ---------------------------------------------------------------------------------------------------------------------
-- What can still be accepted: the stock (the IMS figure for a linked listing, else the listing's quantity) less what
-- accepted, not yet dispatched orders hold. At dispatch the goods leave the stock itself, so they stop counting here.
create function public.open_stock(p_listing_id uuid, p_exclude_order_id uuid default null)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
           when l.inventory_product_id is not null
             then coalesce(public.inventory_sellable(l.inventory_product_id, l.owner_id), 0)
           else l.quantity
         end
         - coalesce((
           select sum(oi.quantity)
             from public.order_items oi
             join public.orders o on o.id = oi.order_id
             join public.listings held on held.id = oi.listing_id
            where o.seller_id = l.owner_id
              and o.status in ('confirmed', 'processing', 'ready')
              and not o.stock_cut_at_confirm
              and o.id is distinct from p_exclude_order_id
              -- several listings may sell one product
              and coalesce(held.inventory_product_id, held.id) = coalesce(l.inventory_product_id, l.id)
         ), 0)
    from public.listings l
   where l.id = p_listing_id;
$$;
revoke execute on function public.open_stock(uuid, uuid) from public, anon, authenticated;

create or replace function public.available_stock(listing_ids uuid[])
returns table (listing_id uuid, available numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select l.id, greatest(public.open_stock(l.id), 0)
    from public.listings l
   where l.id = any(listing_ids);
$$;
revoke execute on function public.available_stock(uuid[]) from public, anon, authenticated;
grant execute on function public.available_stock(uuid[]) to service_role;

create or replace function public.listing_availability(listing_ids uuid[])
returns table (listing_id uuid, availability text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    l.id,
    case
      when coalesce(st.open, 0) <= 0 then 'out_of_stock'
      when l.inventory_product_id is not null and st.open <= p.reorder_threshold then 'low_stock'
      else 'in_stock'
    end
  from public.listings l
  left join public.inventory_products p on p.id = l.inventory_product_id
  left join lateral (select public.open_stock(l.id) as open) st on true
  where l.id = any(listing_ids)
    and (l.status = 'active' or l.owner_id = (select auth.uid()));
$$;
revoke execute on function public.listing_availability(uuid[]) from public;
grant execute on function public.listing_availability(uuid[]) to anon, authenticated;

create or replace function public.check_stock_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  short record;
  v_short boolean := false;
  v_lock_timeout text := current_setting('lock_timeout');
begin
  -- One acceptance per seller at a time, held to the end of the transaction: without it two orders could each see the
  -- last unit as free. Each statement below then reads what the previous acceptance committed.
  perform pg_advisory_xact_lock(hashtextextended('zarailink.reserve:' || new.seller_id::text, 0));
  -- An IMS that cannot be read must not stop the marketplace (D7); dispatch checks the stock again.
  perform set_config('lock_timeout', '2s', true);
  begin
    select wanted.needed, greatest(wanted.available, 0) as available
      into short
      from (
        select sum(oi.quantity) as needed, min(public.open_stock(oi.listing_id, new.id)) as available
          from public.order_items oi
          join public.listings l on l.id = oi.listing_id
         where oi.order_id = new.id
         group by coalesce(l.inventory_product_id, l.id)
      ) wanted
     where wanted.needed > wanted.available
     limit 1;
    v_short := found;
  exception when lock_not_available then
    v_short := false;
  end;
  perform set_config('lock_timeout', v_lock_timeout, true);
  if v_short then
    raise exception 'Not enough stock to confirm this order — needs % but only % available.', short.needed, short.available
      using errcode = 'P0001';
  end if;
  return null;
end;
$$;
revoke execute on function public.check_stock_on_confirm() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. A deleted account's access token stays valid until it expires; it must not place orders with it, which would
--    keep a delivery address nothing clears (O1 verification). Definer, to read auth.users.
-- ---------------------------------------------------------------------------------------------------------------------
create function public.refuse_deleted_buyer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.buyer_id and u.deleted_at is not null)
     and (select auth.uid()) = new.buyer_id then
    raise exception 'This account has been deleted' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_deleted_buyer() from public, anon, authenticated;
create trigger c_refuse_deleted_buyer before insert on public.orders
  for each row execute function public.refuse_deleted_buyer();
