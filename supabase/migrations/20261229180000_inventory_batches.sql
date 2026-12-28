-- D30 W5, batches and buying: lot and expiry, first-expiry-first-out, part receipts and supplier returns.
--
-- A lot is an overlay on the stock rows, not a second stock figure: inventory_stock stays the truth for how much there
-- is, and inventory_batch_stock says how much of it belongs to a known lot. Stock with no lot (everything recorded
-- before this migration, and anything counted or restocked by hand) is the difference. So the lots of a product at a
-- place never add up to more than its stock, and the ledger and reconciliation are unchanged.

-- Expiry is a calendar date on the bag, read where the dealer is.
create function public.inventory_today()
returns date
language sql
stable
set search_path = pg_catalog, pg_temp
as $$ select (now() at time zone 'Asia/Karachi')::date $$;

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.inventory_products (id) on delete restrict,
  purchase_id uuid references public.inventory_purchases (id) on delete set null,
  lot_number text check (char_length(lot_number) <= 60),
  -- The last day the goods may be sold.
  expiry_date date,
  created_at timestamptz not null default now()
);
create index inventory_batches_dealer_id_idx on public.inventory_batches (dealer_id, expiry_date);
create index inventory_batches_product_id_idx on public.inventory_batches (product_id);
create index inventory_batches_purchase_id_idx on public.inventory_batches (purchase_id);

create table public.inventory_batch_stock (
  batch_id uuid not null references public.inventory_batches (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id) on delete restrict,
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  quantity numeric(12, 2) not null default 0 check (quantity >= 0),
  primary key (batch_id, location_id)
);
create index inventory_batch_stock_location_id_idx on public.inventory_batch_stock (location_id);
create index inventory_batch_stock_dealer_id_idx on public.inventory_batch_stock (dealer_id);

-- Which lots a movement took from or put back into, so a transfer, a return or an undo moves the same ones.
create table public.inventory_movement_batches (
  movement_id uuid not null references public.inventory_movements (id) on delete cascade,
  batch_id uuid not null references public.inventory_batches (id) on delete cascade,
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  quantity numeric(12, 2) not null check (quantity > 0),
  primary key (movement_id, batch_id)
);
create index inventory_movement_batches_batch_id_idx on public.inventory_movement_batches (batch_id);
create index inventory_movement_batches_dealer_id_idx on public.inventory_movement_batches (dealer_id);

-- Purchases can now arrive in parts. One receipt row per line and delivery: a report dates and places what arrived.
alter table public.inventory_purchases drop constraint inventory_purchases_status_check;
alter table public.inventory_purchases add constraint inventory_purchases_status_check
  check (status in ('draft', 'part_received', 'received', 'cancelled'));
alter table public.inventory_purchase_items add column quantity_received numeric(12, 2) not null default 0;

create table public.inventory_purchase_receipts (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  purchase_id uuid not null references public.inventory_purchases (id) on delete cascade,
  item_id uuid not null references public.inventory_purchase_items (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id) on delete restrict,
  quantity numeric(12, 2) not null check (quantity > 0),
  batch_id uuid references public.inventory_batches (id) on delete set null,
  received_at timestamptz not null default now()
);
create index inventory_purchase_receipts_dealer_id_idx
  on public.inventory_purchase_receipts (dealer_id, received_at desc);
create index inventory_purchase_receipts_purchase_id_idx on public.inventory_purchase_receipts (purchase_id);
create index inventory_purchase_receipts_item_id_idx on public.inventory_purchase_receipts (item_id);
create index inventory_purchase_receipts_location_id_idx on public.inventory_purchase_receipts (location_id);
create index inventory_purchase_receipts_batch_id_idx on public.inventory_purchase_receipts (batch_id);

-- The line guard allows changes only on a draft. A receipt changes quantity_received alone, on a part-received
-- purchase, so the guard now watches the columns that say what was ordered.
drop trigger guard_inventory_purchase_items_references on public.inventory_purchase_items;
create trigger guard_inventory_purchase_items_references
  before insert or update of purchase_id, dealer_id, product_id, location_id, quantity, unit_cost
  on public.inventory_purchase_items
  for each row execute function public.guard_inventory_references();

-- Purchases already received arrived whole.
update public.inventory_purchase_items i set quantity_received = i.quantity
  from public.inventory_purchases p
 where p.id = i.purchase_id and p.status = 'received';
insert into public.inventory_purchase_receipts (dealer_id, purchase_id, item_id, location_id, quantity, received_at)
select i.dealer_id, i.purchase_id, i.id, i.location_id, i.quantity, p.received_at
  from public.inventory_purchase_items i
  join public.inventory_purchases p on p.id = i.purchase_id
 where p.status = 'received' and p.received_at is not null;

alter table public.inventory_batches enable row level security;
alter table public.inventory_batch_stock enable row level security;
alter table public.inventory_movement_batches enable row level security;
alter table public.inventory_purchase_receipts enable row level security;

-- Read-only to the owner: lots change only with stock, through the functions below (BR-03/04).
create policy "inventory_batches_select_owner" on public.inventory_batches for select to authenticated
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_batch_stock_select_owner" on public.inventory_batch_stock for select to authenticated
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_movement_batches_select_owner" on public.inventory_movement_batches for select to authenticated
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_purchase_receipts_select_owner" on public.inventory_purchase_receipts for select
  to authenticated using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));

revoke all on table public.inventory_batches from public, anon, authenticated, service_role;
revoke all on table public.inventory_batch_stock from public, anon, authenticated, service_role;
revoke all on table public.inventory_movement_batches from public, anon, authenticated, service_role;
revoke all on table public.inventory_purchase_receipts from public, anon, authenticated, service_role;
grant select on table public.inventory_batches to authenticated;
grant select on table public.inventory_batch_stock to authenticated;
grant select on table public.inventory_movement_batches to authenticated;
grant select on table public.inventory_purchase_receipts to authenticated;

-- Takes up to p_quantity of one lot at a movement's place and records it; answers what it took.
create function public.inventory_take_batch(p_movement public.inventory_movements, p_batch_id uuid, p_quantity numeric)
returns numeric
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_take numeric;
begin
  select least(quantity, p_quantity) into v_take from public.inventory_batch_stock
   where batch_id = p_batch_id and location_id = p_movement.location_id
   for update;
  if v_take is null or v_take <= 0 then
    return 0;
  end if;
  update public.inventory_batch_stock set quantity = quantity - v_take
   where batch_id = p_batch_id and location_id = p_movement.location_id;
  insert into public.inventory_movement_batches (movement_id, batch_id, dealer_id, quantity)
  values (p_movement.id, p_batch_id, p_movement.dealer_id, v_take)
  on conflict (movement_id, batch_id) do update
    set quantity = public.inventory_movement_batches.quantity + excluded.quantity;
  return v_take;
end;
$$;

-- Puts p_quantity of one lot at a movement's place and records it.
create function public.inventory_put_batch(p_movement public.inventory_movements, p_batch_id uuid, p_quantity numeric)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.inventory_batch_stock (batch_id, location_id, dealer_id, quantity)
  values (p_batch_id, p_movement.location_id, p_movement.dealer_id, p_quantity)
  on conflict (batch_id, location_id) do update
    set quantity = public.inventory_batch_stock.quantity + excluded.quantity;
  insert into public.inventory_movement_batches (movement_id, batch_id, dealer_id, quantity)
  values (p_movement.id, p_batch_id, p_movement.dealer_id, p_quantity)
  on conflict (movement_id, batch_id) do update
    set quantity = public.inventory_movement_batches.quantity + excluded.quantity;
end;
$$;

-- Every stock change writes a movement, so the lots follow the movement here and no stock function can forget them.
create function public.inventory_batches_follow_movement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  -- Set by remove_expired_stock and return_to_supplier, which name the goods they mean.
  v_batch uuid := nullif(current_setting('inventory.take_batch', true), '')::uuid;
  v_purchase uuid := nullif(current_setting('inventory.take_purchase', true), '')::uuid;
  v_today date := public.inventory_today();
  -- Selling and sending: these never touch an expired lot.
  v_sale boolean := new.source in ('LOCAL_SALE', 'ZARAILINK_ORDER', 'TRANSFER');
  v_left numeric := new.quantity;
  v_loose numeric;
  v_expired numeric;
  r record;
begin
  if new.direction = 'out' then
    select new.quantity_before - coalesce(sum(s.quantity), 0),
           coalesce(sum(s.quantity) filter (where b.expiry_date < v_today), 0)
      into v_loose, v_expired
      from public.inventory_batch_stock s
      join public.inventory_batches b on b.id = s.batch_id
     where b.product_id = new.product_id and s.location_id = new.location_id;
    if v_sale and new.quantity > new.quantity_before - v_expired then
      raise exception 'Only % can be used here; the rest has expired', greatest(new.quantity_before - v_expired, 0)
        using errcode = 'P0001';
    end if;

    -- Sales and expiry take dated lots first, earliest expiry first. Anything else (damage, a count, a correction)
    -- takes loose stock first, since nobody said which bag it was. A named lot or purchase comes before either.
    for r in
      select s.batch_id, b.expiry_date is not null as dated,
             case
               when b.id = v_batch then 0
               when b.purchase_id = v_purchase then 1
               when new.source = 'DAMAGE' and exists (
                 select 1 from public.inventory_movement_batches mb
                   join public.inventory_movements m on m.id = mb.movement_id
                  where m.transfer_id = new.transfer_id and mb.batch_id = b.id) then 1
               when v_sale and b.expiry_date is not null then 2
               when new.source = 'EXPIRY' and b.expiry_date is not null then 2
               else 3
             end as rank
        from public.inventory_batch_stock s
        join public.inventory_batches b on b.id = s.batch_id
       where b.product_id = new.product_id and s.location_id = new.location_id and s.quantity > 0
         and not (v_sale and coalesce(b.expiry_date < v_today, false))
       order by 3, b.expiry_date nulls last, b.created_at, b.id
    loop
      exit when v_left <= 0;
      -- Loose stock is used before the lots left at rank 3.
      if r.rank = 3 and v_loose > 0 then
        v_left := v_left - least(v_loose, v_left);
        v_loose := 0;
        exit when v_left <= 0;
      end if;
      v_left := v_left - public.inventory_take_batch(new, r.batch_id, v_left);
    end loop;

  elsif new.source = 'TRANSFER' and new.transfer_id is not null then
    -- Arriving, or called back: the lots that left with this transfer and have not come in again.
    for r in
      select mb.batch_id,
             sum(case m.direction when 'out' then mb.quantity else -mb.quantity end) as quantity
        from public.inventory_movement_batches mb
        join public.inventory_movements m on m.id = mb.movement_id
       where m.transfer_id = new.transfer_id and m.product_id = new.product_id and m.source = 'TRANSFER'
       group by mb.batch_id
    loop
      exit when v_left <= 0;
      if r.quantity > 0 then
        perform public.inventory_put_batch(new, r.batch_id, least(r.quantity, v_left));
        v_left := v_left - least(r.quantity, v_left);
      end if;
    end loop;

  elsif new.source = 'ZARAILINK_RETURN' then
    for r in
      select mb.batch_id, mb.quantity
        from public.inventory_movement_batches mb
        join public.inventory_movements m on m.id = mb.movement_id
       where m.order_item_id = new.order_item_id and m.source = 'ZARAILINK_ORDER'
    loop
      exit when v_left <= 0;
      perform public.inventory_put_batch(new, r.batch_id, least(r.quantity, v_left));
      v_left := v_left - least(r.quantity, v_left);
    end loop;
  end if;
  return new;
end;
$$;

create trigger inventory_batches_follow_movement after insert on public.inventory_movements
  for each row execute function public.inventory_batches_follow_movement();

-- An undo is marked after its movement is written: what the undone entry took from a lot goes back into it.
create function public.inventory_batches_follow_undo()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
begin
  if new.direction = 'in' and new.reversal_of is not null
     and not exists (select 1 from public.inventory_movement_batches where movement_id = new.id) then
    for r in select batch_id, quantity from public.inventory_movement_batches where movement_id = new.reversal_of loop
      perform public.inventory_put_batch(new, r.batch_id, r.quantity);
    end loop;
  end if;
  return new;
end;
$$;

create trigger inventory_batches_follow_undo after update of reversal_of on public.inventory_movements
  for each row execute function public.inventory_batches_follow_undo();

-- What has expired at a place, or everywhere when p_location_id is null.
create function public.inventory_expired_quantity(p_product_id uuid, p_dealer_id uuid, p_location_id uuid default null)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(sum(s.quantity), 0)
    from public.inventory_batch_stock s
    join public.inventory_batches b on b.id = s.batch_id
   where b.product_id = p_product_id and b.dealer_id = p_dealer_id and b.expiry_date < public.inventory_today()
     and (p_location_id is null or s.location_id = p_location_id)
$$;

-- Expired stock is not for sale: buyers' availability and the dispatch check both read these.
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
         - public.inventory_expired_quantity(p_product_id, p_dealer_id)
         - coalesce((
           select sum(e.quantity) from public.order_events e
            where e.seller_id = p_dealer_id and e.inventory_product_id = p_product_id
              and e.inventory_applied_at is null and e.order_id is distinct from p_exclude_order_id
         ), 0)
    from public.inventory_locations dl
   where dl.dealer_id = p_dealer_id and dl.is_default
$$;

create or replace function public.inventory_sellable_at(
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
         - public.inventory_expired_quantity(p_product_id, p_dealer_id, p_location_id)
         - coalesce((
           select sum(e.quantity) from public.order_events e
            where e.seller_id = p_dealer_id and e.inventory_product_id = p_product_id
              and e.inventory_applied_at is null and e.order_id is distinct from p_exclude_order_id
              and coalesce(e.inventory_location_id, (
                    select d.id from public.inventory_locations d where d.dealer_id = p_dealer_id and d.is_default
                  )) = p_location_id
         ), 0)
$$;

-- Receives part or all of what a purchase still waits for. p_lines: [{item_id, quantity, location_id?, lot_number?,
-- expiry_date?}]. Each line writes one PURCHASE movement and one receipt, and a lot when it has a number or a date.
create function public.receive_purchase_lines(p_purchase_id uuid, p_lines jsonb)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_status text;
  v_line jsonb;
  v_item public.inventory_purchase_items;
  v_quantity numeric;
  v_location uuid;
  v_lot text;
  v_expiry date;
  v_on_hand numeric;
  v_movement public.inventory_movements;
  v_batch uuid;
  v_id uuid;
begin
  -- The row lock makes a second receipt wait and then see what the first one took.
  select status into v_status from public.inventory_purchases
   where id = p_purchase_id and dealer_id = v_dealer
   for update;
  if v_status is null then
    raise exception 'Purchase not found' using errcode = 'P0002';
  elsif v_status not in ('draft', 'part_received') then
    raise exception 'This purchase is already %', v_status using errcode = '22023';
  elsif p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 200 then
    raise exception 'A purchase needs at least one line' using errcode = '22023';
  end if;

  -- Product order, so two receipts lock their products the same way round.
  for v_line in
    select l from jsonb_array_elements(p_lines) l
      left join public.inventory_purchase_items i on i.id = (l ->> 'item_id')::uuid
     order by i.product_id, i.location_id, i.id
  loop
    select * into v_item from public.inventory_purchase_items
     where id = (v_line ->> 'item_id')::uuid and purchase_id = p_purchase_id;
    if v_item.id is null then
      raise exception 'That line is not part of this purchase' using errcode = '22023';
    end if;
    v_quantity := (v_line ->> 'quantity')::numeric;
    if v_quantity is null or v_quantity = 'NaN'::numeric or v_quantity <= 0 then
      raise exception 'The quantity must be more than zero' using errcode = '22023';
    elsif v_quantity > v_item.quantity - v_item.quantity_received then
      raise exception 'Only % is still due on this line', v_item.quantity - v_item.quantity_received
        using errcode = '22023';
    end if;
    v_location := coalesce((v_line ->> 'location_id')::uuid, v_item.location_id);
    perform 1 from public.inventory_locations where id = v_location and dealer_id = v_dealer and is_active for share;
    if not found then
      raise exception 'Every purchase line needs an active location' using errcode = '22023';
    end if;
    v_lot := nullif(trim(v_line ->> 'lot_number'), '');
    v_expiry := (v_line ->> 'expiry_date')::date;
    if v_expiry is not null and v_expiry < public.inventory_today() then
      raise exception 'That expiry date has passed' using errcode = '22023';
    elsif v_expiry is not null and v_expiry > public.inventory_today() + 3650 then
      raise exception 'Check the expiry date: it is more than ten years away' using errcode = '22023';
    end if;

    -- A line with no cost says nothing about the price, so the average is left as it is.
    if v_item.unit_cost is not null then
      perform 1 from public.inventory_products where id = v_item.product_id for no key update;
      select coalesce(sum(quantity), 0) into v_on_hand
        from public.inventory_stock where product_id = v_item.product_id;
      update public.inventory_products
         set cost_price = case
               when cost_price is null or v_on_hand = 0 then v_item.unit_cost
               else round((v_on_hand * cost_price + v_quantity * v_item.unit_cost) / (v_on_hand + v_quantity), 2)
             end
       where id = v_item.product_id;
    end if;

    v_id := public.inventory_apply_movement(
      v_dealer, v_item.product_id, v_location, 'in', 'PURCHASE', v_quantity, null, v_dealer,
      p_purchase_id => p_purchase_id);
    v_batch := null;
    if v_lot is not null or v_expiry is not null then
      insert into public.inventory_batches (dealer_id, product_id, purchase_id, lot_number, expiry_date)
      values (v_dealer, v_item.product_id, p_purchase_id, v_lot, v_expiry)
      returning id into v_batch;
      select * into v_movement from public.inventory_movements where id = v_id;
      perform public.inventory_put_batch(v_movement, v_batch, v_quantity);
    end if;
    insert into public.inventory_purchase_receipts (dealer_id, purchase_id, item_id, location_id, quantity, batch_id)
    values (v_dealer, p_purchase_id, v_item.id, v_location, v_quantity, v_batch);
    update public.inventory_purchase_items set quantity_received = quantity_received + v_quantity
     where id = v_item.id;
  end loop;

  v_status := case when exists (
    select 1 from public.inventory_purchase_items where purchase_id = p_purchase_id and quantity_received < quantity
  ) then 'part_received' else 'received' end;
  update public.inventory_purchases
     set status = v_status, received_at = coalesce(received_at, now())
   where id = p_purchase_id;
  return v_status;
end;
$$;

-- Receiving a purchase whole is receiving everything it still waits for.
create or replace function public.receive_purchase(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_lines jsonb;
begin
  perform 1 from public.inventory_purchases where id = p_purchase_id and dealer_id = v_dealer for update;
  select jsonb_agg(jsonb_build_object('item_id', id, 'quantity', quantity - quantity_received)) into v_lines
    from public.inventory_purchase_items
   where purchase_id = p_purchase_id and dealer_id = v_dealer and quantity_received < quantity;
  -- An unknown, closed or empty purchase is refused by receive_purchase_lines, in the same words.
  perform public.receive_purchase_lines(p_purchase_id, coalesce(v_lines, '[]'::jsonb));
end;
$$;

-- The supplier will not send the rest.
create function public.close_purchase(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_status text;
begin
  select status into v_status from public.inventory_purchases
   where id = p_purchase_id and dealer_id = v_dealer for update;
  if v_status is null then
    raise exception 'Purchase not found' using errcode = 'P0002';
  elsif v_status <> 'part_received' then
    raise exception 'Only a part-received purchase can be closed' using errcode = '22023';
  end if;
  update public.inventory_purchases set status = 'received' where id = p_purchase_id;
end;
$$;

create function public.return_to_supplier(
  p_purchase_id uuid, p_product_id uuid, p_location_id uuid, p_quantity numeric, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_status text;
  v_received numeric;
  v_returned numeric;
  v_id uuid;
begin
  select status into v_status from public.inventory_purchases
   where id = p_purchase_id and dealer_id = v_dealer for update;
  if v_status is null then
    raise exception 'Purchase not found' using errcode = 'P0002';
  elsif v_status not in ('part_received', 'received') then
    raise exception 'Nothing has arrived on this purchase' using errcode = '22023';
  elsif nullif(trim(p_reason), '') is null then
    raise exception 'Say why the goods go back' using errcode = '22023';
  end if;

  select coalesce(sum(quantity_received), 0) into v_received
    from public.inventory_purchase_items where purchase_id = p_purchase_id and product_id = p_product_id;
  -- An undone return is not a return.
  select coalesce(sum(m.quantity), 0) into v_returned
    from public.inventory_movements m
   where m.purchase_id = p_purchase_id and m.product_id = p_product_id and m.source = 'SUPPLIER_RETURN'
     and not exists (select 1 from public.inventory_movements u where u.reversal_of = m.id);
  if p_quantity > v_received - v_returned then
    raise exception 'Only % of this purchase can go back', greatest(v_received - v_returned, 0)
      using errcode = '22023';
  end if;

  perform set_config('inventory.take_purchase', p_purchase_id::text, true);
  v_id := public.inventory_apply_movement(
    v_dealer, p_product_id, p_location_id, 'out', 'SUPPLIER_RETURN', p_quantity, trim(p_reason), v_dealer,
    p_purchase_id => p_purchase_id);
  perform set_config('inventory.take_purchase', '', true);
  return v_id;
end;
$$;

-- Writes off one expired lot at one place.
create function public.remove_expired_stock(p_batch_id uuid, p_location_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_batch public.inventory_batches;
  v_quantity numeric;
  v_id uuid;
begin
  select * into v_batch from public.inventory_batches where id = p_batch_id and dealer_id = v_dealer;
  if not found then
    raise exception 'Lot not found' using errcode = 'P0002';
  elsif v_batch.expiry_date is null or v_batch.expiry_date >= public.inventory_today() then
    raise exception 'This lot has not expired' using errcode = '22023';
  end if;
  -- The stock row first, the order every movement locks in.
  perform 1 from public.inventory_stock
   where product_id = v_batch.product_id and location_id = p_location_id for update;
  select quantity into v_quantity from public.inventory_batch_stock
   where batch_id = p_batch_id and location_id = p_location_id;
  if v_quantity is null or v_quantity <= 0 then
    raise exception 'None of this lot is left here' using errcode = '22023';
  end if;
  perform set_config('inventory.take_batch', p_batch_id::text, true);
  v_id := public.inventory_apply_movement(
    v_dealer, v_batch.product_id, p_location_id, 'out', 'EXPIRY', v_quantity, 'Expired', v_dealer);
  perform set_config('inventory.take_batch', '', true);
  return v_id;
end;
$$;

-- Goods sent back to a supplier net off what was bought.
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
           coalesce(sum(s.qty) filter (where s.source in ('RESTOCK', 'PURCHASE', 'SUPPLIER_RETURN')), 0)
             as restocks_and_purchases,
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

revoke all on function public.inventory_today() from public, anon, authenticated, service_role;
revoke all on function public.inventory_take_batch(public.inventory_movements, uuid, numeric)
  from public, anon, authenticated, service_role;
revoke all on function public.inventory_put_batch(public.inventory_movements, uuid, numeric)
  from public, anon, authenticated, service_role;
revoke all on function public.inventory_batches_follow_movement() from public, anon, authenticated, service_role;
revoke all on function public.inventory_batches_follow_undo() from public, anon, authenticated, service_role;
revoke all on function public.inventory_expired_quantity(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.receive_purchase_lines(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.close_purchase(uuid) from public, anon, authenticated, service_role;
revoke all on function public.return_to_supplier(uuid, uuid, uuid, numeric, text)
  from public, anon, authenticated, service_role;
revoke all on function public.remove_expired_stock(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.receive_purchase_lines(uuid, jsonb) to authenticated;
grant execute on function public.close_purchase(uuid) to authenticated;
grant execute on function public.return_to_supplier(uuid, uuid, uuid, numeric, text) to authenticated;
grant execute on function public.remove_expired_stock(uuid, uuid) to authenticated;
