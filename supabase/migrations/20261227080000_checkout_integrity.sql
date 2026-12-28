-- Plan O, phase O1: a checkout that can be trusted (docs/plan-orders-o1.md; findings F01-F05).
--
-- A signed-in user can write orders through PostgREST without the API, so every rule here lives in the database:
--   * place_orders() places all sellers' orders and their items in one transaction, or nothing, and returns the same
--     orders when the same checkout key is sent again;
--   * the delivery charge is the seller's (D23), never the buyer's proposal; it is still its own line (BR-09);
--   * an order carries where to deliver and whom to call, or says the buyer collects;
--   * an order has a number, and each line keeps the item's name and unit after the listing is gone;
--   * items are added only while the order is being placed, and an order cannot be committed without any.

-- ── the seller's delivery charge (D23) ───────────────────────────────────

alter table public.profiles
  add column delivery_charge numeric(12, 2) not null default 0
  constraint profiles_delivery_charge_range check (delivery_charge between 0 and 100000);

-- A buyer cannot read a seller's profile row, and the charge is a price the seller advertises.
create or replace view public.profiles_public as
select id, full_name, avatar_url, delivery_charge from public.profiles;

-- ── orders: number, delivery details, checkout key ───────────────────────

create sequence public.order_number_seq;
grant usage on sequence public.order_number_seq to authenticated, service_role;

alter table public.orders
  add column order_number bigint,
  add column fulfilment text not null default 'delivery'
    constraint orders_fulfilment_known check (fulfilment in ('delivery', 'pickup')),
  add column delivery_address text constraint orders_delivery_address_length check (char_length(delivery_address) <= 300),
  add column delivery_city text constraint orders_delivery_city_length check (char_length(delivery_city) <= 80),
  add column contact_phone text constraint orders_contact_phone_length check (char_length(contact_phone) <= 20),
  add column buyer_note text constraint orders_buyer_note_length check (char_length(buyer_note) <= 500),
  add column checkout_key text constraint orders_checkout_key_length check (char_length(checkout_key) <= 128);

-- Existing orders are numbered oldest first, without looking like they changed today.
alter table public.orders disable trigger set_orders_updated_at;
update public.orders o
set order_number = n.number
from (select id, row_number() over (order by created_at, id) as number from public.orders) n
where n.id = o.id;
alter table public.orders enable trigger set_orders_updated_at;

select setval('public.order_number_seq', coalesce((select max(order_number) from public.orders), 0) + 1, false);

alter table public.orders
  alter column order_number set not null,
  add constraint orders_order_number_key unique (order_number);

create unique index orders_checkout_key_idx on public.orders (buyer_id, checkout_key, seller_id)
  where checkout_key is not null;

-- The database numbers every order, whoever inserts it. A trigger and no column default: a default would take a number
-- too, and every other one would be skipped.
create function public.number_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.order_number := nextval('public.order_number_seq');
  return new;
end;
$$;

revoke execute on function public.number_order() from public, anon, authenticated;

create trigger a_number_order
  before insert on public.orders
  for each row execute function public.number_order();

-- ── order items: what was bought, kept ───────────────────────────────────

alter table public.order_items add column title text, add column unit text;

update public.order_items oi
set title = l.title, unit = l.unit
from public.listings l
where l.id = oi.listing_id;

-- Copied from the listing, so a client cannot name its own line. Runs after a_guard_order_items_insert.
create function public.snapshot_order_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select l.title, l.unit into new.title, new.unit from public.listings l where l.id = new.listing_id;
  return new;
end;
$$;

revoke execute on function public.snapshot_order_item() from public, anon, authenticated;

create trigger b_snapshot_order_item
  before insert on public.order_items
  for each row execute function public.snapshot_order_item();

-- ── orders: INSERT guard ─────────────────────────────────────────────────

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

  -- A new order is always pending, unpriced and placed now (the 48 hour expiry counts from here).
  new.status := 'pending';
  -- The legacy marker below is the migration's alone: a buyer setting it would skip the stock cut at dispatch.
  new.stock_cut_at_confirm := false;
  new.admin_action_reason := null;
  new.product_subtotal := 0;
  new.created_at := now();
  return new;
end;
$$;

-- ── order items: only while the order is being placed ────────────────────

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
  if the_order.status <> 'pending' then
    raise exception 'Items can only be added to a pending order' using errcode = '23514';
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

-- ── an order without items is never committed ────────────────────────────

create function public.check_order_has_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and exists (select 1 from public.orders o where o.id = new.id)
     and not exists (select 1 from public.order_items i where i.order_id = new.id) then
    raise exception 'An order needs at least one item' using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke execute on function public.check_order_has_items() from public, anon, authenticated;

create constraint trigger orders_must_have_items
  after insert on public.orders
  deferrable initially deferred
  for each row execute function public.check_order_has_items();

-- ── the checkout ─────────────────────────────────────────────────────────

-- Invoker rights: row-level security and the guards above apply exactly as for direct inserts. What this adds is one
-- transaction for every seller's order, the replay of a repeated key, and the check that the buyer pays what they saw.
-- ZL001: a listing is gone (the message is its id). ZL002: a price or delivery charge changed.
create function public.place_orders(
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
    insert into public.orders (
      buyer_id, seller_id, fulfilment, delivery_address, delivery_city, contact_phone, buyer_note, checkout_key
    )
    values (
      buyer, seller.id, coalesce(p_details ->> 'fulfilment', 'delivery'), p_details ->> 'delivery_address',
      p_details ->> 'delivery_city', p_details ->> 'contact_phone', p_details ->> 'buyer_note', p_checkout_key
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

revoke execute on function public.place_orders(jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function public.place_orders(jsonb, jsonb, text, jsonb) to authenticated;

-- ── account deletion keeps the order, not the address ────────────────────

-- Fired by the deletion itself (the API soft-deletes the auth user), so no signed-in user can call it to erase where
-- an order went and then dispute it. Definer: it writes rows the auth service's role cannot. An open order keeps its
-- address until it finishes (below), because it still has to be delivered.
create function public.forget_deleted_buyer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
  set delivery_address = null, delivery_city = null, contact_phone = null, buyer_note = null
  where buyer_id = new.id
    and status in ('completed', 'cancelled', 'rejected', 'refunded', 'expired', 'payment_failed');
  -- A stored checkout reply carries the address too, and nothing else would ever remove a deleted user's rows.
  delete from public.idempotency_keys where user_id = new.id;
  return new;
end;
$$;

revoke execute on function public.forget_deleted_buyer() from public, anon, authenticated;

create trigger forget_deleted_buyer
  after update of deleted_at on auth.users
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.forget_deleted_buyer();

-- An order that was still open at deletion loses the details when it finishes. Definer, to read auth.users. Named to
-- run after the update guards.
create function public.forget_finished_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.buyer_id and u.deleted_at is not null) then
    new.delivery_address := null;
    new.delivery_city := null;
    new.contact_phone := null;
    new.buyer_note := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.forget_finished_order() from public, anon, authenticated;

create trigger z_forget_finished_order
  before update of status on public.orders
  for each row when (new.status in ('completed', 'cancelled', 'rejected', 'refunded', 'expired', 'payment_failed'))
  execute function public.forget_finished_order();
