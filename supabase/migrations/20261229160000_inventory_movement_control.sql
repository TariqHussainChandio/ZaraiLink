-- D30 W4 (movement control): goods are sent and later received, stock is counted, orders keep stock aside, and the
-- seller chooses at dispatch which place the goods leave from. Replaces "the default place is what the marketplace
-- sells" (D8): what a dealer can sell is now what all their places hold.
--
-- The ledger stays the only record of stock. Sending writes the 'out' half of a TRANSFER; receiving writes the 'in' half,
-- and any shortage as a DAMAGE movement with the dealer's reason, so goods lost on the road show as a loss.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Transfers
-- ---------------------------------------------------------------------------------------------------------------------

create table public.inventory_transfers (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  from_location_id uuid not null references public.inventory_locations (id),
  to_location_id uuid not null references public.inventory_locations (id),
  status text not null default 'sent' check (status in ('sent', 'received', 'cancelled')),
  vehicle text check (length(vehicle) <= 80),
  shortage_reason text check (length(shortage_reason) <= 300),
  sent_at timestamptz not null default now(),
  closed_at timestamptz,
  check (from_location_id <> to_location_id)
);
create index inventory_transfers_dealer_id_idx on public.inventory_transfers (dealer_id, sent_at desc);
create index inventory_transfers_from_location_id_idx on public.inventory_transfers (from_location_id);
create index inventory_transfers_to_location_id_idx on public.inventory_transfers (to_location_id);

create table public.inventory_transfer_lines (
  transfer_id uuid not null references public.inventory_transfers (id) on delete cascade,
  product_id uuid not null references public.inventory_products (id),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  quantity_sent numeric(12, 2) not null check (quantity_sent > 0 and quantity_sent <> 'NaN'),
  quantity_received numeric(12, 2)
    check (quantity_received >= 0 and quantity_received <= quantity_sent),
  primary key (transfer_id, product_id)
);
create index inventory_transfer_lines_product_id_idx on public.inventory_transfer_lines (product_id);
create index inventory_transfer_lines_dealer_id_idx on public.inventory_transfer_lines (dealer_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Stock counts
-- ---------------------------------------------------------------------------------------------------------------------

create table public.inventory_counts (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id),
  status text not null default 'open' check (status in ('open', 'posted', 'cancelled')),
  started_at timestamptz not null default now(),
  closed_at timestamptz
);
create index inventory_counts_dealer_id_idx on public.inventory_counts (dealer_id, started_at desc);
create index inventory_counts_location_id_idx on public.inventory_counts (location_id);
-- One count at a time per place, so two half-finished counts cannot both correct the same stock.
create unique index inventory_counts_one_open_idx on public.inventory_counts (location_id) where status = 'open';

create table public.inventory_count_lines (
  count_id uuid not null references public.inventory_counts (id) on delete cascade,
  product_id uuid not null references public.inventory_products (id) on delete cascade,
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  counted numeric(12, 2) check (counted >= 0 and counted <> 'NaN'),
  -- What the records said at the moment this line was counted. Sales after that are not part of the difference.
  expected numeric(12, 2) check (expected >= 0 and expected <> 'NaN'),
  counted_at timestamptz,
  primary key (count_id, product_id),
  check ((counted is null) = (expected is null))
);
create index inventory_count_lines_product_id_idx on public.inventory_count_lines (product_id);
create index inventory_count_lines_dealer_id_idx on public.inventory_count_lines (dealer_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Dealer only (BR-03/04): the owner reads; every write goes through the functions below
-- ---------------------------------------------------------------------------------------------------------------------

alter table public.inventory_transfers enable row level security;
alter table public.inventory_transfer_lines enable row level security;
alter table public.inventory_counts enable row level security;
alter table public.inventory_count_lines enable row level security;

create policy "inventory_transfers_select_owner" on public.inventory_transfers for select
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_transfer_lines_select_owner" on public.inventory_transfer_lines for select
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_counts_select_owner" on public.inventory_counts for select
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_count_lines_select_owner" on public.inventory_count_lines for select
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));

revoke all on public.inventory_transfers, public.inventory_transfer_lines, public.inventory_counts,
  public.inventory_count_lines from public, anon, authenticated, service_role;
grant select on public.inventory_transfers to authenticated;
grant select on public.inventory_transfer_lines to authenticated;
grant select on public.inventory_counts to authenticated;
grant select on public.inventory_count_lines to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Sending, receiving and calling back a transfer
-- ---------------------------------------------------------------------------------------------------------------------

-- p_lines: [{"product_id": uuid, "quantity": number}, ...]
create function public.send_transfer(
  p_from_location_id uuid, p_to_location_id uuid, p_lines jsonb, p_vehicle text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_transfer uuid;
  v_line record;
begin
  if p_from_location_id = p_to_location_id then
    raise exception 'Choose two different locations' using errcode = '22023';
  end if;
  if (select count(*) from public.inventory_locations
       where id in (p_from_location_id, p_to_location_id) and dealer_id = v_dealer and is_active) <> 2 then
    raise exception 'The product or location is not yours' using errcode = '42501';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 50 then
    raise exception 'Choose between 1 and 50 goods to send' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct l ->> 'product_id') from jsonb_array_elements(p_lines) l) then
    raise exception 'Each product goes on one line' using errcode = '22023';
  end if;

  insert into public.inventory_transfers (dealer_id, from_location_id, to_location_id, vehicle)
  values (v_dealer, p_from_location_id, p_to_location_id, nullif(trim(p_vehicle), ''))
  returning id into v_transfer;

  -- Product order, so two sends from one place lock their stock rows the same way round.
  for v_line in
    select (l ->> 'product_id')::uuid as product_id, (l ->> 'quantity')::numeric as quantity
      from jsonb_array_elements(p_lines) l
     order by 1
  loop
    perform public.inventory_apply_movement(
      v_dealer, v_line.product_id, p_from_location_id, 'out', 'TRANSFER', v_line.quantity, null, v_dealer,
      p_transfer_id => v_transfer);
    insert into public.inventory_transfer_lines (transfer_id, product_id, dealer_id, quantity_sent)
    values (v_transfer, v_line.product_id, v_dealer, v_line.quantity);
  end loop;
  return v_transfer;
end;
$$;

-- p_lines: what arrived, [{"product_id": uuid, "quantity": number}, ...], one entry for every line sent.
create function public.receive_transfer(p_transfer_id uuid, p_lines jsonb, p_shortage_reason text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_transfer public.inventory_transfers;
  v_line record;
  v_reason text := nullif(trim(p_shortage_reason), '');
  v_short boolean := false;
begin
  -- The row lock makes a second receipt wait, then find the transfer already closed.
  select * into v_transfer from public.inventory_transfers
   where id = p_transfer_id and dealer_id = v_dealer for update;
  if not found then
    raise exception 'Transfer not found' using errcode = 'P0002';
  elsif v_transfer.status <> 'sent' then
    raise exception 'This transfer is already %', v_transfer.status using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or (select count(*) from public.inventory_transfer_lines where transfer_id = p_transfer_id)
        <> (select count(distinct t.product_id)
              from public.inventory_transfer_lines t
              join jsonb_array_elements(p_lines) l on (l ->> 'product_id')::uuid = t.product_id
             where t.transfer_id = p_transfer_id)
     or jsonb_array_length(p_lines)
        <> (select count(*) from public.inventory_transfer_lines where transfer_id = p_transfer_id) then
    raise exception 'Say how much of each product arrived' using errcode = '22023';
  end if;

  for v_line in
    select t.product_id, t.quantity_sent, (l ->> 'quantity')::numeric as received
      from public.inventory_transfer_lines t
      join jsonb_array_elements(p_lines) l on (l ->> 'product_id')::uuid = t.product_id
     where t.transfer_id = p_transfer_id
     order by t.product_id
  loop
    if v_line.received is null or v_line.received = 'NaN'::numeric or v_line.received < 0
       or v_line.received > v_line.quantity_sent or v_line.received <> round(v_line.received, 2) then
      raise exception 'What arrived must be between nothing and what was sent' using errcode = '22023';
    end if;
    update public.inventory_transfer_lines set quantity_received = v_line.received
     where transfer_id = p_transfer_id and product_id = v_line.product_id;
    -- The whole sent quantity comes in, and the missing part goes out again as a loss: the ledger then shows both.
    perform public.inventory_apply_movement(
      v_dealer, v_line.product_id, v_transfer.to_location_id, 'in', 'TRANSFER', v_line.quantity_sent, null, v_dealer,
      p_transfer_id => p_transfer_id);
    if v_line.received < v_line.quantity_sent then
      v_short := true;
      if v_reason is null then
        raise exception 'Say why goods are short' using errcode = '22023';
      end if;
      perform public.inventory_apply_movement(
        v_dealer, v_line.product_id, v_transfer.to_location_id, 'out', 'DAMAGE',
        v_line.quantity_sent - v_line.received, v_reason, v_dealer, p_transfer_id => p_transfer_id);
    end if;
  end loop;

  update public.inventory_transfers
     set status = 'received', closed_at = now(), shortage_reason = case when v_short then v_reason end
   where id = p_transfer_id;
end;
$$;

-- Goods not yet received go back where they came from (a wrong entry, or the vehicle did not leave).
create function public.cancel_transfer(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_status text;
  v_part public.inventory_movements;
  v_new uuid;
begin
  select status into v_status from public.inventory_transfers
   where id = p_transfer_id and dealer_id = v_dealer for update;
  if v_status is null then
    raise exception 'Transfer not found' using errcode = 'P0002';
  elsif v_status <> 'sent' then
    raise exception 'This transfer is already %', v_status using errcode = '22023';
  end if;
  for v_part in
    select * from public.inventory_movements m
     where m.transfer_id = p_transfer_id and m.dealer_id = v_dealer and m.direction = 'out' and m.reversal_of is null
     order by m.product_id
  loop
    v_new := public.inventory_apply_movement(
      v_dealer, v_part.product_id, v_part.location_id, 'in', 'TRANSFER', v_part.quantity, 'Undo', v_dealer,
      p_transfer_id => p_transfer_id);
    update public.inventory_movements set reversal_of = v_part.id where id = v_new;
  end loop;
  update public.inventory_transfers set status = 'cancelled', closed_at = now() where id = p_transfer_id;
end;
$$;

revoke execute on function public.send_transfer(uuid, uuid, jsonb, text) from public, anon;
revoke execute on function public.receive_transfer(uuid, jsonb, text) from public, anon;
revoke execute on function public.cancel_transfer(uuid) from public, anon;
grant execute on function public.send_transfer(uuid, uuid, jsonb, text) to authenticated;
grant execute on function public.receive_transfer(uuid, jsonb, text) to authenticated;
grant execute on function public.cancel_transfer(uuid) to authenticated;

-- Undo (W1) with the two-step transfer: while the goods are on the way, undo calls them back; once received, the dealer
-- sends them back instead, so the record of what arrived (and what was short) stands.
alter function public.undo_movement(uuid) rename to undo_entry;
revoke execute on function public.undo_entry(uuid) from public, anon, authenticated;

create function public.undo_movement(p_movement_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_transfer uuid;
  v_status text;
  v_reversal uuid;
begin
  select m.transfer_id, t.status into v_transfer, v_status
    from public.inventory_movements m
    join public.inventory_transfers t on t.id = m.transfer_id
   where m.id = p_movement_id and m.dealer_id = v_dealer;
  if v_transfer is null then
    return public.undo_entry(p_movement_id);
  end if;
  if v_status <> 'sent' then
    raise exception 'These goods are no longer on the way. Send them back instead.' using errcode = '22023';
  end if;
  perform public.cancel_transfer(v_transfer);
  select r.id into v_reversal from public.inventory_movements r where r.reversal_of = p_movement_id;
  return v_reversal;
end;
$$;
revoke execute on function public.undo_movement(uuid) from public, anon;
grant execute on function public.undo_movement(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Counting
-- ---------------------------------------------------------------------------------------------------------------------

-- Returns the open count of a place, starting one (a line per product kept there) if there is none.
create function public.start_count(p_location_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_count uuid;
begin
  -- The place row is locked, so two taps start one count.
  perform 1 from public.inventory_locations
    where id = p_location_id and dealer_id = v_dealer and is_active for no key update;
  if not found then
    raise exception 'The product or location is not yours' using errcode = '42501';
  end if;
  select id into v_count from public.inventory_counts where location_id = p_location_id and status = 'open';
  if v_count is not null then
    return v_count;
  end if;
  insert into public.inventory_counts (dealer_id, location_id) values (v_dealer, p_location_id) returning id into v_count;
  insert into public.inventory_count_lines (count_id, product_id, dealer_id)
  select v_count, s.product_id, v_dealer
    from public.inventory_stock s
    join public.inventory_products p on p.id = s.product_id and p.is_active
   where s.location_id = p_location_id;
  return v_count;
end;
$$;

-- What the dealer counted for one product; null clears it again.
create function public.save_count_line(p_count_id uuid, p_product_id uuid, p_counted numeric)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_location uuid;
  v_status text;
begin
  select location_id, status into v_location, v_status from public.inventory_counts
   where id = p_count_id and dealer_id = v_dealer for no key update;
  if v_status is null then
    raise exception 'Count not found' using errcode = 'P0002';
  elsif v_status <> 'open' then
    raise exception 'This count is already %', v_status using errcode = '22023';
  end if;
  if p_counted is not null
     and (p_counted = 'NaN'::numeric or p_counted < 0 or p_counted >= 10000000000 or p_counted <> round(p_counted, 2)) then
    raise exception 'The quantity is not valid' using errcode = '22023';
  end if;
  update public.inventory_count_lines l
     set counted = p_counted,
         expected = case when p_counted is null then null else coalesce(
           (select s.quantity from public.inventory_stock s
             where s.product_id = l.product_id and s.location_id = v_location), 0) end,
         counted_at = case when p_counted is null then null else now() end
   where l.count_id = p_count_id and l.product_id = p_product_id;
  if not found then
    raise exception 'This product is not on the count' using errcode = 'P0002';
  end if;
end;
$$;

-- Writes each difference as an adjustment and closes the count. Returns how many products were corrected. The difference
-- is applied to what is there now, so goods sold while counting stay sold.
create function public.post_count(p_count_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_location uuid;
  v_status text;
  v_line record;
  v_corrected integer := 0;
begin
  select location_id, status into v_location, v_status from public.inventory_counts
   where id = p_count_id and dealer_id = v_dealer for update;
  if v_status is null then
    raise exception 'Count not found' using errcode = 'P0002';
  elsif v_status <> 'open' then
    raise exception 'This count is already %', v_status using errcode = '22023';
  end if;
  for v_line in
    select l.product_id, l.counted - l.expected as difference, p.name
      from public.inventory_count_lines l
      join public.inventory_products p on p.id = l.product_id
     where l.count_id = p_count_id and l.counted is not null and l.counted <> l.expected
     order by l.product_id
  loop
    begin
      perform public.inventory_apply_movement(
        v_dealer, v_line.product_id, v_location,
        case when v_line.difference > 0 then 'in' else 'out' end::public.inventory_movement_direction,
        'MANUAL_ADJUSTMENT', abs(v_line.difference), 'Stock count', v_dealer);
    exception when raise_exception then
      raise exception 'Less % is left than the count would take away. Count it again.', v_line.name
        using errcode = '22023';
    end;
    v_corrected := v_corrected + 1;
  end loop;
  update public.inventory_counts set status = 'posted', closed_at = now() where id = p_count_id;
  return v_corrected;
end;
$$;

create function public.cancel_count(p_count_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
begin
  update public.inventory_counts set status = 'cancelled', closed_at = now()
   where id = p_count_id and dealer_id = v_dealer and status = 'open';
  if not found then
    raise exception 'Count not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.start_count(uuid) from public, anon;
revoke execute on function public.save_count_line(uuid, uuid, numeric) from public, anon;
revoke execute on function public.post_count(uuid) from public, anon;
revoke execute on function public.cancel_count(uuid) from public, anon;
grant execute on function public.start_count(uuid) to authenticated;
grant execute on function public.save_count_line(uuid, uuid, numeric) to authenticated;
grant execute on function public.post_count(uuid) to authenticated;
grant execute on function public.cancel_count(uuid) to authenticated;

-- A place cannot close while goods are on the way to or from it, or a count of it is open.
create or replace function public.guard_inventory_location_close()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if old.is_active and not new.is_active then
    if exists (select 1 from public.inventory_stock s where s.location_id = new.id and s.quantity > 0) then
      raise exception 'Move the goods out of this place before closing it' using errcode = '23514';
    elsif exists (
      select 1 from public.inventory_transfers t
       where t.status = 'sent' and new.id in (t.from_location_id, t.to_location_id)
    ) then
      raise exception 'Goods are still on the way to or from this place' using errcode = '23514';
    elsif exists (select 1 from public.inventory_counts c where c.location_id = new.id and c.status = 'open') then
      raise exception 'Finish or cancel the count of this place first' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. The place an order leaves from
-- ---------------------------------------------------------------------------------------------------------------------

-- The seller's choice, kept beside the order (not on it: the buyer reads orders, and where a dealer keeps goods is
-- private). No policy and no client grant: it is written by set_dispatch_location and read by the dispatch trigger, as the
-- outbox (order_events) is.
create table public.order_dispatch_sources (
  order_id uuid primary key references public.orders (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id) on delete cascade,
  chosen_at timestamptz not null default now()
);
create index order_dispatch_sources_location_id_idx on public.order_dispatch_sources (location_id);
alter table public.order_dispatch_sources enable row level security;
revoke all on public.order_dispatch_sources from public, anon, authenticated, service_role;
grant select on public.order_dispatch_sources to service_role;

-- No foreign key on purpose: it would make every insert into the outbox lock inventory_locations, so a locked inventory
-- would stop the dispatch (D7). The functions that read it check that the place is the seller's and still open.
alter table public.order_events add column inventory_location_id uuid;
create index order_events_inventory_location_id_idx on public.order_events (inventory_location_id);
comment on column public.order_events.inventory_location_id is
  'The place the seller chose to send this line from; null means their default place.';

-- Null clears an earlier choice. Only before the goods leave.
create function public.set_dispatch_location(p_order_id uuid, p_location_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
-- A busy inventory answers quickly, so the dispatch that follows is not held up.
set lock_timeout = '2s'
as $$
declare
  v_dealer uuid := public.inventory_caller();
begin
  perform 1 from public.orders o
    where o.id = p_order_id and o.seller_id = v_dealer and o.status in ('confirmed', 'processing', 'ready')
    for no key update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if p_location_id is null then
    delete from public.order_dispatch_sources where order_id = p_order_id;
    return;
  end if;
  if not exists (
    select 1 from public.inventory_locations l where l.id = p_location_id and l.dealer_id = v_dealer and l.is_active
  ) then
    raise exception 'The product or location is not yours' using errcode = '42501';
  end if;
  insert into public.order_dispatch_sources (order_id, location_id) values (p_order_id, p_location_id)
  on conflict (order_id) do update set location_id = excluded.location_id, chosen_at = now();
end;
$$;
revoke execute on function public.set_dispatch_location(uuid, uuid) from public, anon;
grant execute on function public.set_dispatch_location(uuid, uuid) to authenticated;

-- What a dealer can still sell of a product: everything their places hold (goods on the way are in none) minus what
-- dispatched lines still owe. Replaces the default-place figure (D8), since any place can now serve an order. Null when
-- the dealer has no default place (stock unknown).
create or replace function public.inventory_sellable(
  p_product_id uuid, p_dealer_id uuid, p_exclude_order_id uuid default null
)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
           select sum(s.quantity) from public.inventory_stock s
            where s.product_id = p_product_id and s.dealer_id = p_dealer_id
         ), 0)
         - coalesce((
           select sum(e.quantity) from public.order_events e
            where e.seller_id = p_dealer_id and e.inventory_product_id = p_product_id
              and e.inventory_applied_at is null and e.order_id is distinct from p_exclude_order_id
         ), 0)
    from public.inventory_locations dl
   where dl.dealer_id = p_dealer_id and dl.is_default
$$;

-- The same for one place: what a dispatch from there may take.
create function public.inventory_sellable_at(
  p_product_id uuid, p_dealer_id uuid, p_location_id uuid, p_exclude_order_id uuid default null
)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
           select s.quantity from public.inventory_stock s
            where s.product_id = p_product_id and s.location_id = p_location_id and s.dealer_id = p_dealer_id
         ), 0)
         - coalesce((
           select sum(e.quantity) from public.order_events e
            where e.seller_id = p_dealer_id and e.inventory_product_id = p_product_id
              and e.inventory_applied_at is null and e.order_id is distinct from p_exclude_order_id
              and coalesce(e.inventory_location_id, (
                    select d.id from public.inventory_locations d where d.dealer_id = p_dealer_id and d.is_default
                  )) = p_location_id
         ), 0)
$$;
revoke execute on function public.inventory_sellable_at(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- "Kept for orders": accepted orders whose goods have not left, and dispatched lines the inventory has not applied yet.
-- Shown to the dealer only; nothing here blocks checkout.
create function public.inventory_reservations()
returns table (product_id uuid, order_id uuid, order_number bigint, status text, quantity numeric)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_dealer uuid := public.inventory_caller();
begin
  return query
    select held.product_id, o.id, o.order_number, o.status::text, sum(held.quantity)
      from (
        select l.inventory_product_id as product_id, oi.order_id, oi.quantity
          from public.order_items oi
          join public.orders accepted on accepted.id = oi.order_id
          join public.listings l on l.id = oi.listing_id
         where accepted.seller_id = v_dealer and accepted.status in ('confirmed', 'processing', 'ready')
           and not accepted.stock_cut_at_confirm and l.inventory_product_id is not null
        union all
        select e.inventory_product_id, e.order_id, e.quantity
          from public.order_events e
         where e.seller_id = v_dealer and e.inventory_applied_at is null and e.inventory_product_id is not null
      ) held
      join public.orders o on o.id = held.order_id
     group by held.product_id, o.id, o.order_number, o.status
     order by o.order_number, held.product_id;
end;
$$;
revoke execute on function public.inventory_reservations() from public, anon;
grant execute on function public.inventory_reservations() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Dispatch and retry take from the chosen place
-- ---------------------------------------------------------------------------------------------------------------------

-- As in 20261022090000, except the place: the one chosen at dispatch, else the default.
create or replace function public.apply_dispatch_event(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.order_events%rowtype;
  v_product uuid;
  v_location uuid;
  v_status text;
  v_error text;
begin
  select * into v_event from public.order_events where id = p_event_id for update;
  if not found then
    raise exception 'Dispatch event not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.inventory_movements
     where source = 'ZARAILINK_ORDER' and order_item_id = v_event.order_item_id
  ) then
    v_status := 'skipped_duplicate';
  else
    -- F4: the product recorded at dispatch, while it exists and is active. Once the dealer deletes it (the API
    -- deactivates a product with history and unlinks its listings; one without is removed and the column set null), the
    -- line falls back to the listing's current link, so relinking the listing resolves it; that product is then recorded
    -- on the event, so later retries and the owed count follow it. A relink while the recorded product is still active
    -- changes nothing.
    select p.id into v_product from public.inventory_products p
     where p.id = v_event.inventory_product_id and p.is_active;
    if v_product is null then
      select p.id into v_product
        from public.listings l
        join public.inventory_products p on p.id = l.inventory_product_id and p.is_active
       where l.id = v_event.listing_id;
      if v_product is not null then
        update public.order_events set inventory_product_id = v_product where id = p_event_id;
      end if;
    end if;
    -- The place chosen at dispatch, while it is open; otherwise the default place.
    select id into v_location from public.inventory_locations
     where dealer_id = v_event.seller_id and is_active and id = v_event.inventory_location_id;
    if v_location is null then
      select id into v_location from public.inventory_locations
       where dealer_id = v_event.seller_id and is_default;
    end if;
    if v_product is null or v_location is null then
      v_status := 'failed';
      v_error := case
        when v_product is not null then 'No default location'
        when exists (select 1 from public.listings l where l.id = v_event.listing_id and l.inventory_product_id is not null)
          then 'The listing''s product is inactive'
        else 'The listing is not linked to a product'
      end;
    else
      begin
        perform public.inventory_apply_movement(
          v_event.seller_id, v_product, v_location, 'out', 'ZARAILINK_ORDER', v_event.quantity,
          'Marketplace order', null, v_event.order_id, v_event.order_item_id);
        v_status := 'applied';
      exception
        when lock_not_available or query_canceled then
          -- The stock was locked past lock_timeout (set by apply_order_dispatch): an IMS fault, not a shortage.
          v_status := 'failed';
          v_error := 'Inventory was unavailable; retry';
        when others then
          -- A failure is logged for the dealer, never raised back to the marketplace (SRDS §53.39).
          v_status := 'failed';
          v_error := sqlerrm;
      end;
    end if;
  end if;

  insert into public.inventory_sync_log (dealer_id, order_event_id, order_id, order_item_id, listing_id, status, error)
  values (v_event.seller_id, p_event_id, v_event.order_id, v_event.order_item_id, v_event.listing_id, v_status, v_error)
  on conflict (order_event_id) do update
    set status = case when public.inventory_sync_log.status = 'applied' then 'applied' else excluded.status end,
        error = excluded.error,
        order_id = excluded.order_id,
        order_item_id = excluded.order_item_id,
        listing_id = excluded.listing_id,
        attempts = public.inventory_sync_log.attempts + 1,
        processed_at = now();

  if v_status in ('applied', 'skipped_duplicate') then
    update public.order_events set inventory_applied_at = coalesce(inventory_applied_at, now()) where id = p_event_id;
  end if;
  return v_status;
end;
$$;

-- As in 20261022090000, except that the chosen place is recorded on each line and checked for the shortage (D6).
create or replace function public.apply_order_dispatch()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
  v_default uuid;
  v_chosen uuid;
  v_place uuid;
  v_lock_timeout text;
  v_deadline timestamptz;
begin
  -- Runs as the owner so it reaches the seller's stock whoever dispatches (the guard already made sure it is the seller).
  -- It runs after the status update, so a raise rolls the dispatch back with it.

  if not old.stock_cut_at_confirm then
    -- Lines on a listing with no product link: the listing's own quantity is the stock, no IMS involved. Locked in a
    -- fixed order so two dispatches cannot both pass the check; summed per listing (order_items_order_listing_uidx
    -- already allows one line per listing in an order, so this only keeps the check right if that index goes).
    perform l.id
      from public.listings l
     where l.id in (select oi.listing_id from public.order_items oi where oi.order_id = new.id)
       and l.inventory_product_id is null
     order by l.id
       for update;
    for r in
      select sum(oi.quantity) as quantity, l.quantity as available
        from public.order_items oi
        join public.listings l on l.id = oi.listing_id
       where oi.order_id = new.id and l.inventory_product_id is null
       group by l.id, l.quantity
    loop
      if r.quantity > r.available then
        raise exception 'Not enough stock to dispatch this order — needs % but only % in stock.', r.quantity, r.available
          using errcode = 'P0001';
      end if;
    end loop;
    -- At 0 the listing is sold; raising the quantity again reopens it (reopen_sold_listing, A4).
    for r in
      select oi.quantity, oi.listing_id
        from public.order_items oi
        join public.listings l on l.id = oi.listing_id
       where oi.order_id = new.id and l.inventory_product_id is null
    loop
      update public.listings
         set quantity = quantity - r.quantity,
             status = case when quantity - r.quantity <= 0 then 'sold'::public.listing_status else status end
       where id = r.listing_id;
    end loop;
  end if;

  -- One event per line (the outbox, D7), with the product it deducts from recorded now (F4). A line the IMS must apply
  -- (a linked product, stock not already cut at confirm by the legacy path) starts unapplied; every other line has
  -- nothing for the IMS to do and is applied now.
  -- The seller's choice of place. Reading it must not stop a dispatch: without it the default place is used.
  v_lock_timeout := current_setting('lock_timeout');
  begin
    -- Bounded like the rest of the inventory work: past statement_timeout the whole dispatch would be cancelled.
    perform set_config('lock_timeout', '1s', true);
    select s.location_id into v_chosen
      from public.order_dispatch_sources s
      join public.inventory_locations l on l.id = s.location_id and l.dealer_id = new.seller_id and l.is_active
     where s.order_id = new.id;
  exception when others then
    v_chosen := null;
  end;
  perform set_config('lock_timeout', v_lock_timeout, true);

  insert into public.order_events (
    order_id, order_item_id, seller_id, listing_id, quantity, type, inventory_product_id, inventory_applied_at,
    inventory_location_id
  )
  select new.id, oi.id, new.seller_id, oi.listing_id, oi.quantity, 'dispatched', l.inventory_product_id,
         case when l.inventory_product_id is not null and not old.stock_cut_at_confirm then null else now() end,
         v_chosen
    from public.order_items oi
    left join public.listings l on l.id = oi.listing_id
   where oi.order_id = new.id;

  if not exists (select 1 from public.order_events where order_id = new.id and inventory_applied_at is null) then
    return null;
  end if;

  v_lock_timeout := current_setting('lock_timeout');
  v_deadline := clock_timestamp() + interval '6 seconds';
  perform set_config('zarailink.ims_deadline', v_deadline::text, true);
  begin
    -- Two bounds, because two different things make the IMS wait (B3 smoke: a 2 second bound on everything turned a
    -- competing dispatch into an "IMS fault", so two dispatches racing for the same stock both went through):
    --   * a table-level lock on inventory_stock (an outage, a migration, a manual lock) blocks this ROW EXCLUSIVE lock:
    --     2 seconds, then the IMS is unavailable (D7);
    --   * a row lock held by another dispatch or stock movement of the same product is ordinary contention between short
    --     transactions: wait for it (up to 5 seconds, or what is left of the budget), so D6 then reads the stock that
    --     transaction left. Only a row lock held longer than that counts as unavailable.
    perform set_config('lock_timeout', '2s', true);
    lock table public.inventory_stock in row exclusive mode;
    perform set_config('lock_timeout',
      greatest(1, least(5000, floor(extract(epoch from v_deadline - clock_timestamp()) * 1000)))::int || 'ms', true);
    -- No retry of the seller's older lines before the check: D6 already counts them as owed (inventory_sellable), and
    -- the pass below applies them ahead of this order's lines (oldest first per product).
    select id into v_default from public.inventory_locations where dealer_id = new.seller_id and is_default;
    v_place := coalesce(v_chosen, v_default);
    if v_place is not null then
      -- Lock the stock rows this order takes, in a fixed order, so two dispatches cannot both pass the check below.
      perform s.product_id
        from public.inventory_stock s
       where s.location_id = v_place
         and s.product_id in (
           select e.inventory_product_id from public.order_events e
            where e.order_id = new.id and e.inventory_applied_at is null)
       order by s.product_id
         for update;
      for r in
        select sum(e.quantity) as quantity,
               public.inventory_sellable_at(e.inventory_product_id, new.seller_id, v_place, new.id) as available
          from public.order_events e
         where e.order_id = new.id and e.inventory_applied_at is null
         group by e.inventory_product_id
      loop
        if r.available is not null and r.quantity > r.available then
          raise exception 'Not enough stock to dispatch this order — needs % but only % available.',
            r.quantity, greatest(r.available, 0)
            using errcode = 'P0001';
        end if;
      end loop;
    end if;

    -- Apply the seller's pending lines, this order's included, through the ordered retry pass: older lines first, and a
    -- new line of a product whose older line still cannot apply waits behind it. apply_dispatch_event logs a failure
    -- instead of raising it. It stops at the same deadline.
    perform public.retry_dispatch_events_for(new.seller_id);
    -- This order's lines the pass did not reach before the deadline: logged, so the dealer sees them pending.
    insert into public.inventory_sync_log (dealer_id, order_event_id, order_id, order_item_id, listing_id, status, error)
    select e.seller_id, e.id, e.order_id, e.order_item_id, e.listing_id, 'failed', 'Inventory was busy at dispatch; retry'
      from public.order_events e
     where e.order_id = new.id and e.inventory_applied_at is null
    on conflict (order_event_id) do nothing;
  exception
    when raise_exception then
      -- The known shortage above (P0001): D6 refuses the dispatch as a whole. Every other error is caught inside
      -- apply_dispatch_event or retry_dispatch_events_for, so this is the only P0001 that reaches here.
      raise;
    when others then
      insert into public.inventory_sync_log (dealer_id, order_event_id, order_id, order_item_id, listing_id, status, error)
      select e.seller_id, e.id, e.order_id, e.order_item_id, e.listing_id, 'failed',
             'Inventory was unavailable at dispatch; retry'
        from public.order_events e
       where e.order_id = new.id and e.inventory_applied_at is null
      on conflict (order_event_id) do update
        set status = 'failed', error = excluded.error,
            attempts = public.inventory_sync_log.attempts + 1, processed_at = now();
  end;
  perform set_config('lock_timeout', v_lock_timeout, true);
  perform set_config('zarailink.ims_deadline', '', true);

  return null;
end;
$$;
