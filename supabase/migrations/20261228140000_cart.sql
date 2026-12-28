-- Plan O5 (D28): the cart is kept on the server, so it follows the account to another phone (docs/plan-orders-o5.md).
-- A guest's cart stays on the phone and is merged in at sign-in (D18). Only its owner reads a cart.

create table public.cart_items (
  -- A key of its own on purpose: with (user_id, listing_id) as the primary key, PostgREST reads this table as a
  -- many-to-many link between profiles and listings, and every listing that embeds its owner becomes ambiguous.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100000),
  -- The price the buyer last saw and accepted; written by the database, so "price changed" cannot be faked away.
  seen_price numeric(12, 2),
  added_at timestamptz not null default now(),
  unique (user_id, listing_id)
);
create index cart_items_listing_id_idx on public.cart_items (listing_id);

alter table public.cart_items enable row level security;
revoke all on public.cart_items from anon, authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;

create policy cart_items_select_own on public.cart_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy cart_items_insert_own on public.cart_items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and not (select public.is_suspended())
    and (select public.is_account_approved())
    and (select public.caller_role()) in ('farmer', 'buyer', 'dealer') -- D9: who buys
    and exists (select 1 from public.listings l
                 where l.id = cart_items.listing_id and l.status = 'active' and l.owner_id <> (select auth.uid()))
  );
create policy cart_items_update_own on public.cart_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and not (select public.is_suspended()) and (select public.is_account_approved()));
create policy cart_items_delete_own on public.cart_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Stamps the price the buyer is looking at: on adding, and when they accept a new one. Also holds the line limit that a
-- checkout takes (CheckoutRequest: 100).
create function public.stamp_cart_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT'
     and not exists (select 1 from public.cart_items where user_id = new.user_id and listing_id = new.listing_id)
     and (select count(*) from public.cart_items where user_id = new.user_id) >= 100 then
    raise exception 'The cart is full' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' or new.seen_price is distinct from old.seen_price then
    select price into new.seen_price from public.listings where id = new.listing_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_cart_item() from public, anon, authenticated;
create trigger stamp_cart_item
  before insert or update on public.cart_items
  for each row execute function public.stamp_cart_item();

-- The caller's cart with each line checked against the listing as it is now. A word, never the stock figure (SRDS §15).
create function public.cart_lines()
returns table (
  listing_id uuid, quantity integer, seller_id uuid, title text, unit text, image text,
  price numeric, seen_price numeric, problem text
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  line record;
  v_available numeric;
  v_lock_timeout text := current_setting('lock_timeout');
begin
  -- As on confirm (check_stock_on_confirm): a hung IMS must not hang the cart; checkout and dispatch still check.
  perform set_config('lock_timeout', '2s', true);
  for line in
    select c.listing_id, c.quantity, c.seen_price, l.owner_id, l.title, l.unit, l.images[1] as image, l.price, l.status
      from public.cart_items c
      join public.listings l on l.id = c.listing_id
     where c.user_id = (select auth.uid())
     order by c.added_at, c.listing_id
  loop
    listing_id := line.listing_id;
    quantity := line.quantity;
    seller_id := line.owner_id;
    title := line.title;
    unit := line.unit;
    image := line.image;
    price := line.price;
    seen_price := line.seen_price;
    begin
      v_available := public.open_stock(line.listing_id);
    exception when lock_not_available then
      v_available := null;
    end;
    problem := case
                 when line.status <> 'active' then 'unavailable'
                 when line.quantity > v_available then 'not_enough'
                 when line.price is distinct from line.seen_price then 'price_changed'
               end;
    return next;
  end loop;
  perform set_config('lock_timeout', v_lock_timeout, true);
end;
$$;
revoke execute on function public.cart_lines() from public, anon;
grant execute on function public.cart_lines() to authenticated;

-- A guest's lines join the account's cart at sign-in. The larger quantity wins, so merging twice changes nothing; a
-- listing no longer for sale is left out. Runs as the caller, under the policies above.
create function public.merge_cart(p_items jsonb)
returns void
language sql
security invoker
set search_path = public, pg_temp
as $$
  insert into public.cart_items as c (user_id, listing_id, quantity)
  select (select auth.uid()), x.listing_id, least(sum(x.quantity), 100000)::integer
    from jsonb_to_recordset(p_items) as x (listing_id uuid, quantity integer)
    join public.listings l on l.id = x.listing_id
   where l.status = 'active' and l.owner_id <> (select auth.uid()) and x.quantity > 0
   group by x.listing_id
  on conflict (user_id, listing_id) do update set quantity = greatest(c.quantity, excluded.quantity);
$$;
revoke execute on function public.merge_cart(jsonb) from public, anon;
grant execute on function public.merge_cart(jsonb) to authenticated;

-- What has been ordered leaves the cart, in the checkout's own transaction.
create function public.drop_ordered_from_cart()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.cart_items c
   using public.orders o
   where o.id = new.order_id and c.user_id = o.buyer_id and c.listing_id = new.listing_id;
  return null;
end;
$$;
revoke execute on function public.drop_ordered_from_cart() from public, anon, authenticated;
create trigger drop_ordered_from_cart
  after insert on public.order_items
  for each row execute function public.drop_ordered_from_cart();

-- A deleted account keeps no cart (as 20261228130000, with the cart added).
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
  delete from public.cart_items where user_id = new.id;
  return new;
end;
$$;
