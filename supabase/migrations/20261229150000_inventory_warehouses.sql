-- D30 W3 (real warehouses): what a place is (city, keeper, how much it holds) and a minimum per product per place.
--
-- A product's reorder_threshold stays the minimum wherever a place has none of its own. A place with a rule is weighed
-- even if the goods were never kept there, because setting a minimum says the dealer means to hold them.

alter table public.inventory_locations
  add column city text check (length(city) <= 80),
  add column keeper_name text check (length(keeper_name) <= 120),
  add column keeper_phone text check (length(keeper_phone) <= 30),
  add column capacity numeric(12, 2) check (capacity > 0 and capacity <> 'NaN');
comment on column public.inventory_locations.capacity is
  'Roughly how much the place holds, as the dealer says it (bags, cartons). Shown only; nothing is refused above it.';

create table public.inventory_reorder_rules (
  product_id uuid not null references public.inventory_products (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id) on delete cascade,
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  min_quantity numeric(12, 2) not null check (min_quantity >= 0 and min_quantity <> 'NaN'),
  updated_at timestamptz not null default now(),
  primary key (product_id, location_id)
);
create index inventory_reorder_rules_location_id_idx on public.inventory_reorder_rules (location_id);
create index inventory_reorder_rules_dealer_id_idx on public.inventory_reorder_rules (dealer_id);
create trigger set_inventory_reorder_rules_updated_at before update on public.inventory_reorder_rules
  for each row execute function public.set_updated_at();

alter table public.inventory_reorder_rules enable row level security;
-- Dealer-only (BR-03/04). A rule may name only the dealer's own product and place.
create policy "inventory_reorder_rules_select_owner" on public.inventory_reorder_rules for select
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()));
create policy "inventory_reorder_rules_insert_owner" on public.inventory_reorder_rules for insert
  with check (
    dealer_id = (select auth.uid()) and (select public.is_approved_dealer()) and not (select public.is_suspended())
    and exists (select 1 from public.inventory_products p where p.id = product_id and p.dealer_id = (select auth.uid()))
    and exists (select 1 from public.inventory_locations l where l.id = location_id and l.dealer_id = (select auth.uid()))
  );
create policy "inventory_reorder_rules_update_owner" on public.inventory_reorder_rules for update
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()) and not (select public.is_suspended()))
  with check (
    dealer_id = (select auth.uid()) and (select public.is_approved_dealer()) and not (select public.is_suspended())
    and exists (select 1 from public.inventory_products p where p.id = product_id and p.dealer_id = (select auth.uid()))
    and exists (select 1 from public.inventory_locations l where l.id = location_id and l.dealer_id = (select auth.uid()))
  );
create policy "inventory_reorder_rules_delete_owner" on public.inventory_reorder_rules for delete
  using (dealer_id = (select auth.uid()) and (select public.is_approved_dealer()) and not (select public.is_suspended()));

revoke all on public.inventory_reorder_rules from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.inventory_reorder_rules to authenticated;

-- The notification: the default place (what the marketplace sells from) and any place given a minimum of its own.
create or replace function public.notify_inventory_stock_low()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_threshold numeric;
begin
  -- inventory_apply_movement creates a zero row before its first update; that placeholder is not a stock level.
  if tg_op = 'INSERT' and new.quantity = 0 then
    return null;
  end if;
  select r.min_quantity into v_threshold
    from public.inventory_reorder_rules r
   where r.product_id = new.product_id and r.location_id = new.location_id;
  if v_threshold is null then
    select p.reorder_threshold into v_threshold
      from public.inventory_products p
      join public.inventory_locations l on l.id = new.location_id and l.is_default
     where p.id = new.product_id;
  end if;
  if v_threshold is null or new.quantity > v_threshold then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.quantity <= v_threshold then
    return null;
  end if;
  if not coalesce(
    (select s.notify_low_stock from public.inventory_alert_settings s where s.dealer_id = new.dealer_id), true
  ) then
    return null;
  end if;

  perform public.create_notification(
    new.dealer_id, 'inventory_low_stock',
    jsonb_build_object(
      'product_id', new.product_id, 'location_id', new.location_id,
      'stock_quantity', new.quantity, 'min_stock_threshold', v_threshold
    ),
    false
  );
  return null;
end;
$$;
revoke execute on function public.notify_inventory_stock_low() from public, anon, authenticated;

-- The buyer's availability word uses the same minimum the dealer's alert does at the default place.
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
      when l.inventory_product_id is not null and st.open <= coalesce(
        (select r.min_quantity
           from public.inventory_reorder_rules r
           join public.inventory_locations d on d.id = r.location_id and d.is_default
          where r.product_id = p.id),
        p.reorder_threshold
      ) then 'low_stock'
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
