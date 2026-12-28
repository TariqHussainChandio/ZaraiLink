-- Plan O4: failed delivery, returns and refunds (docs/plan-orders-o4.md).
--   * the seller can say a delivery failed; the buyer can contest it (D25);
--   * the buyer asks to return a whole order, the seller decides, and says whether the goods can be sold again;
--   * resellable goods go back to stock once, as a ZARAILINK_RETURN movement or onto the listing;
--   * cash is refunded by the seller and confirmed by the buyer (BR-11: ZaraiLink holds nothing), online payments by the
--     simulated gateway.

alter table public.orders add column delivery_failed_at timestamptz;

create table public.order_returns (
  order_id uuid primary key references public.orders (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'received')),
  reason text not null check (char_length(reason) between 1 and 500),
  decision_reason text check (char_length(decision_reason) <= 500),
  resellable boolean,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  received_at timestamptz
);

create table public.order_refunds (
  order_id uuid primary key references public.orders (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  method text not null check (method in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa')),
  reference text check (char_length(reference) <= 100),
  sent_at timestamptz not null default now(),
  confirmed_at timestamptz
);

-- Read by whoever can read the order (the policy's subquery runs under the caller's row-level security); written only by
-- the functions below.
alter table public.order_returns enable row level security;
alter table public.order_refunds enable row level security;
revoke all on public.order_returns, public.order_refunds from anon, authenticated;
grant select on public.order_returns to authenticated;
grant select on public.order_refunds to authenticated;
grant select on public.order_returns to service_role;
grant select on public.order_refunds to service_role;
create policy order_returns_select on public.order_returns for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_returns.order_id));
create policy order_refunds_select on public.order_refunds for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_refunds.order_id));

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Status moves
-- ---------------------------------------------------------------------------------------------------------------------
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
    new.delivery_failed_at := null;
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
  elsif new.status = 'delivery_failed' then
    new.delivery_failed_at := now();
  elsif new.status in ('delivered', 'completed') and old.delivery_failed_at is null then
    new.delivered_at := coalesce(new.delivered_at, now());
  elsif new.status = 'disputed' then
    new.disputed_at := now();
  end if;
  return new;
end;
$$;

-- Until when the buyer can report a problem: 7 days from the last thing that happened to the goods. An open return keeps
-- it open, and a refused one gives 7 days from the refusal.
create or replace function public.dispute_until(o public.orders)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case
           when o.disputed_at is null and o.status::text in ('dispatched', 'delivery_failed', 'delivered', 'completed')
             then greatest(
               coalesce(o.delivered_at, o.delivery_failed_at, o.dispatched_at, o.updated_at),
               (select case when r.status in ('requested', 'approved') then now() else r.decided_at end
                  from public.order_returns r where r.order_id = o.id)
             ) + interval '7 days'
         end;
$$;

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
    if new.status::text not in ('refunded', 'completed', 'returned') then
      raise exception 'A disputed order can only be completed, returned or refunded' using errcode = '23514';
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
      ('dispatched', 'delivery_failed'),
      ('dispatched', 'disputed'), ('delivery_failed', 'disputed'), ('delivered', 'disputed'), ('completed', 'disputed')
    ) as allowed (from_status, to_status)
    where allowed.from_status = old.status::text and allowed.to_status = new.status::text
  ) then
    raise exception 'Cannot move an order from % to %', old.status, new.status using errcode = '23514';
  end if;

  if old.status = 'awaiting_payment' and caller <> old.buyer_id then
    raise exception 'Only the buyer can cancel an order that is not paid yet' using errcode = '42501';
  end if;
  if new.status::text in ('confirmed', 'rejected', 'processing', 'ready', 'dispatched', 'delivery_failed')
     and caller <> old.seller_id then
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
    if public.dispute_until(old) <= now() then
      raise exception 'The time to report a problem with this order has passed' using errcode = '23514';
    end if;
  end if;

  if new.status::text in ('rejected', 'cancelled', 'disputed', 'delivery_failed') then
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

-- An admin may also settle a dispute as returned (plan §3): the policy of 20261228110000 with that status added.
alter policy "orders_update_participants" on public.orders
  with check (
    ((buyer_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((seller_id = (select auth.uid())) and (not (select public.is_suspended())) and (select public.is_account_approved()))
    or ((select public.is_admin_aal2()) and (status = any (array['refunded'::public.order_status, 'completed'::public.order_status, 'returned'::public.order_status])))
    or ((select public.is_admin_aal2()) and (status = 'cancelled'::public.order_status))
  );

-- An order with a return still open does not complete by itself.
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
     and exists (select 1 from public.payments p where p.order_id = o.id and p.status = 'successful')
     and not exists (select 1 from public.order_returns r
                      where r.order_id = o.id and r.status in ('requested', 'approved'));
$$;

-- A returned order settles its online payment like any order that ends unfulfilled, and a finished one forgets a
-- deleted buyer's address.
drop trigger settle_sandbox_payment_on_order_end on public.orders;
create trigger settle_sandbox_payment_on_order_end
  after update of status on public.orders
  for each row
  when (
    new.status is distinct from old.status
    and new.status in ('cancelled', 'rejected', 'expired', 'payment_failed', 'refunded', 'returned')
  )
  execute function public.settle_sandbox_payment_on_order_end();

drop trigger z_forget_finished_order on public.orders;
create trigger z_forget_finished_order
  before update of status on public.orders
  for each row when (new.status in ('completed', 'cancelled', 'rejected', 'refunded', 'expired', 'payment_failed', 'returned'))
  execute function public.forget_finished_order();

create or replace function public.forget_deleted_buyer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
     set delivery_address = null, delivery_city = null, contact_phone = null, buyer_note = null
   where buyer_id = new.id
     and status in ('completed', 'cancelled', 'rejected', 'refunded', 'expired', 'payment_failed', 'returned');
  -- A stored checkout reply carries the address too, and nothing else would ever remove a deleted user's rows.
  delete from public.idempotency_keys where user_id = new.id;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Returns
-- ---------------------------------------------------------------------------------------------------------------------
-- The order, locked, if the caller is that side of it and in good standing.
create function public.own_order(p_order_id uuid, p_side text)
returns public.orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders;
begin
  select * into the_order from public.orders where id = p_order_id for update;
  if (case p_side when 'buyer' then the_order.buyer_id else the_order.seller_id end) is distinct from (select auth.uid())
     or (select public.is_suspended()) or not (select public.is_account_approved()) then
    raise exception 'Only the % of this order can do this', p_side using errcode = '42501';
  end if;
  return the_order;
end;
$$;
revoke execute on function public.own_order(uuid, text) from public, anon, authenticated;

create function public.notify_order_event(p_user_id uuid, p_order_id uuid, p_event text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.create_notification(p_user_id, 'order_status_changed',
                                    jsonb_build_object('order_id', p_order_id, 'status', p_event));
$$;
revoke execute on function public.notify_order_event(uuid, uuid, text) from public, anon, authenticated;

create function public.request_return(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders := public.own_order(p_order_id, 'buyer');
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
begin
  if the_order.status::text not in ('delivered', 'completed') then
    raise exception 'Only a delivered order can be returned' using errcode = '23514';
  end if;
  -- No delivery, no window: a failed delivery an admin settled as completed was never handed over.
  if the_order.delivered_at is null or the_order.delivered_at <= now() - interval '7 days' then
    raise exception 'The time to return this order has passed' using errcode = '23514';
  end if;
  if v_reason is null then
    raise exception 'A reason is required' using errcode = '23514';
  end if;
  if exists (select 1 from public.order_returns where order_id = p_order_id) then
    raise exception 'A return was already asked for this order' using errcode = '23514';
  end if;
  insert into public.order_returns (order_id, reason) values (p_order_id, v_reason);
  perform public.notify_order_event(the_order.seller_id, p_order_id, 'return_requested');
end;
$$;

create function public.decide_return(p_order_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders := public.own_order(p_order_id, 'seller');
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
begin
  if the_order.status::text not in ('delivered', 'completed') then
    raise exception 'There is no return waiting for your answer' using errcode = '23514';
  end if;
  if not p_approve and v_reason is null then
    raise exception 'Say why the return is refused' using errcode = '23514';
  end if;
  update public.order_returns
     set status = case when p_approve then 'approved' else 'rejected' end, decision_reason = v_reason, decided_at = now()
   where order_id = p_order_id and status = 'requested';
  if not found then
    raise exception 'There is no return waiting for your answer' using errcode = '23514';
  end if;
  perform public.notify_order_event(the_order.buyer_id, p_order_id,
                                    case when p_approve then 'return_approved' else 'return_rejected' end);
end;
$$;

-- The goods are back with the seller: after a failed delivery, or an approved return. The order becomes `returned`, once,
-- so stock is put back once.
create function public.receive_returned_goods(p_order_id uuid, p_resellable boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders := public.own_order(p_order_id, 'seller');
  line record;
begin
  if p_resellable is null then
    raise exception 'Say whether the goods can be sold again' using errcode = '23514';
  end if;
  -- The third case: an admin settled a dispute as returned, and the goods have not been taken back yet.
  if not (
    the_order.status::text = 'delivery_failed'
    or (the_order.status::text in ('delivered', 'completed')
        and exists (select 1 from public.order_returns where order_id = p_order_id and status = 'approved'))
    or (the_order.status::text = 'returned' and the_order.admin_action_reason is not null
        and not exists (select 1 from public.order_returns where order_id = p_order_id and status = 'received'))
  ) then
    raise exception 'No goods are expected back for this order' using errcode = '23514';
  end if;

  if p_resellable then
    -- Lines that left the listing's own stock. Judged by what was recorded at dispatch, not by the link the listing has
    -- now: linking or unlinking it in between would otherwise restock twice, or not at all.
    for line in
      select oi.listing_id, sum(oi.quantity) as quantity
        from public.order_items oi
        join public.listings l on l.id = oi.listing_id
        left join public.order_events e on e.order_item_id = oi.id and e.type = 'dispatched'
       where oi.order_id = p_order_id
         and case when e.id is null then l.inventory_product_id else e.inventory_product_id end is null
       group by oi.listing_id
    loop
      update public.listings
         set quantity = quantity + line.quantity,
             status = case when status = 'sold' then 'active'::public.listing_status else status end
       where id = line.listing_id;
    end loop;
    -- Inventory products: back to where each line was taken from, exactly what was taken.
    for line in
      select m.product_id, m.location_id, m.quantity, m.order_item_id
        from public.inventory_movements m
       where m.order_id = p_order_id and m.source = 'ZARAILINK_ORDER' and m.direction = 'out'
       order by m.product_id
    loop
      perform public.inventory_apply_movement(
        the_order.seller_id, line.product_id, line.location_id, 'in', 'ZARAILINK_RETURN', line.quantity,
        'Returned marketplace order', the_order.seller_id, p_order_id, line.order_item_id);
    end loop;
    -- A line the inventory never got to deduct must not be deducted now.
    delete from public.inventory_sync_log s using public.order_events e
     where s.order_event_id = e.id and e.order_id = p_order_id and e.inventory_applied_at is null;
    update public.order_events set inventory_applied_at = now()
     where order_id = p_order_id and inventory_applied_at is null;
  end if;

  update public.order_returns set status = 'received', resellable = p_resellable, received_at = now()
   where order_id = p_order_id and status = 'approved';
  -- The record that the goods are back, so an admin-settled return is restocked once.
  if the_order.status::text = 'returned' then
    insert into public.order_returns (order_id, status, reason, resellable, received_at)
    values (p_order_id, 'received', left(coalesce(the_order.status_reason, the_order.admin_action_reason), 500),
            p_resellable, now())
    on conflict (order_id) do update set status = 'received', resellable = excluded.resellable, received_at = now();
  end if;
  -- Money that was never received, cash or an old bank transfer, is no longer owed.
  update public.payments set status = 'cancelled'
   where order_id = p_order_id and method in ('cod', 'bank_transfer') and status in ('pending', 'processing');
  update public.orders set status = 'returned' where id = p_order_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Refunds of money the seller was paid directly
-- ---------------------------------------------------------------------------------------------------------------------
create function public.record_refund(p_order_id uuid, p_amount numeric, p_method text, p_reference text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders := public.own_order(p_order_id, 'seller');
begin
  if the_order.status::text not in ('returned', 'refunded')
     or not exists (select 1 from public.payments p
                     where p.order_id = p_order_id and p.provider = 'manual' and p.status = 'successful') then
    raise exception 'No refund is owed on this order' using errcode = '23514';
  end if;
  if p_amount is null or p_amount = 'NaN'::numeric or p_amount <= 0 or p_amount > the_order.total then
    raise exception 'The refund must be more than zero and at most the order total' using errcode = '23514';
  end if;
  if exists (select 1 from public.order_refunds where order_id = p_order_id) then
    raise exception 'This refund is already recorded' using errcode = '23514';
  end if;
  insert into public.order_refunds (order_id, amount, method, reference)
  values (p_order_id, p_amount, p_method, nullif(btrim(p_reference, E' \t\r\n'), ''));
  perform public.notify_order_event(the_order.buyer_id, p_order_id, 'refund_sent');
end;
$$;

create function public.confirm_refund(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  the_order public.orders := public.own_order(p_order_id, 'buyer');
begin
  update public.order_refunds set confirmed_at = now() where order_id = p_order_id and confirmed_at is null;
  if not found then
    raise exception 'There is no refund waiting for your confirmation' using errcode = '23514';
  end if;
  update public.payments set status = 'refunded'
   where order_id = p_order_id and provider = 'manual' and status = 'successful';
  perform public.notify_order_event(the_order.seller_id, p_order_id, 'refund_confirmed');
end;
$$;

revoke execute on function public.request_return(uuid, text) from public, anon;
revoke execute on function public.decide_return(uuid, boolean, text) from public, anon;
revoke execute on function public.receive_returned_goods(uuid, boolean) from public, anon;
revoke execute on function public.record_refund(uuid, numeric, text, text) from public, anon;
revoke execute on function public.confirm_refund(uuid) from public, anon;
grant execute on function public.request_return(uuid, text) to authenticated;
grant execute on function public.decide_return(uuid, boolean, text) to authenticated;
grant execute on function public.receive_returned_goods(uuid, boolean) to authenticated;
grant execute on function public.record_refund(uuid, numeric, text, text) to authenticated;
grant execute on function public.confirm_refund(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. The inventory ledger
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.inventory_movements drop constraint inventory_movements_order_source;
alter table public.inventory_movements add constraint inventory_movements_order_source
  check (order_item_id is null or source in ('ZARAILINK_ORDER', 'ZARAILINK_RETURN'));
-- A line comes back once, as it goes out once (SRDS §21).
create unique index inventory_movements_order_item_return_once_idx
  on public.inventory_movements (order_item_id) where source = 'ZARAILINK_RETURN';

create or replace function public.record_movement(
  p_product_id uuid, p_location_id uuid, p_direction public.inventory_movement_direction,
  p_source public.inventory_movement_source, p_quantity numeric, p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
begin
  if p_source in ('ZARAILINK_ORDER', 'ZARAILINK_RETURN', 'PURCHASE', 'TRANSFER') then
    raise exception '% movements are recorded by their own flow', p_source using errcode = '22023';
  end if;
  if (p_source in ('LOCAL_SALE', 'DAMAGE', 'EXPIRY') and p_direction <> 'out')
     or (p_source = 'RESTOCK' and p_direction <> 'in') then
    raise exception 'A % movement cannot go %', p_source, p_direction using errcode = '22023';
  end if;
  if p_source in ('MANUAL_ADJUSTMENT', 'DAMAGE', 'EXPIRY', 'OTHER') and coalesce(trim(p_reason), '') = '' then
    raise exception 'A % movement needs a reason', p_source using errcode = '22023';
  end if;
  return public.inventory_apply_movement(
    v_dealer, p_product_id, p_location_id, p_direction, p_source, p_quantity, nullif(trim(p_reason), ''), v_dealer);
end;
$$;

-- SRDS §25. Returns are netted into marketplace sales, so the identity keeps the same columns.
create or replace function public.inventory_reconciliation()
returns table (
  product_id uuid, marketplace_sales numeric, local_sales numeric, adjustments numeric, restocks_and_purchases numeric,
  losses numeric, transfers numeric, other numeric, ledger_total numeric, current_stock numeric, balanced boolean
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with signed as (
    select m.product_id, m.source, case m.direction when 'in' then m.quantity else -m.quantity end as qty
      from public.inventory_movements m
  ), totals as (
    select p.id as product_id,
           coalesce(sum(s.qty) filter (where s.source in ('ZARAILINK_ORDER', 'ZARAILINK_RETURN')), 0) as marketplace_sales,
           coalesce(sum(s.qty) filter (where s.source = 'LOCAL_SALE'), 0) as local_sales,
           coalesce(sum(s.qty) filter (where s.source = 'MANUAL_ADJUSTMENT'), 0) as adjustments,
           coalesce(sum(s.qty) filter (where s.source in ('RESTOCK', 'PURCHASE')), 0) as restocks_and_purchases,
           coalesce(sum(s.qty) filter (where s.source in ('DAMAGE', 'EXPIRY')), 0) as losses,
           coalesce(sum(s.qty) filter (where s.source = 'TRANSFER'), 0) as transfers,
           coalesce(sum(s.qty) filter (where s.source = 'OTHER'), 0) as other,
           coalesce(sum(s.qty), 0) as ledger_total
      from public.inventory_products p
      left join signed s on s.product_id = p.id
     group by p.id
  )
  select t.*, coalesce(st.quantity, 0), t.ledger_total = coalesce(st.quantity, 0)
    from totals t
    left join (select product_id, sum(quantity) as quantity from public.inventory_stock group by product_id) st
      on st.product_id = t.product_id
$$;
