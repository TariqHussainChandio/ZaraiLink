-- D30, phase W2: corrections to the dealer's inventory.
--   * A place that still holds stock cannot be closed. A closed place is hidden from the app, so its stock would be
--     counted in the totals with no way to see or move it.
--   * Receiving a purchase keeps the product's cost at the weighted average of what is on hand and what arrived, so the
--     stock value follows the prices really paid instead of the figure typed when the product was added.

-- Places already closed while holding stock are opened again, so the rule holds from the start.
update public.inventory_locations l set is_active = true
 where not l.is_active
   and exists (select 1 from public.inventory_stock s where s.location_id = l.id and s.quantity > 0);

create function public.guard_inventory_location_close()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if old.is_active and not new.is_active
     and exists (select 1 from public.inventory_stock s where s.location_id = new.id and s.quantity > 0) then
    raise exception 'Move the goods out of this place before closing it' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_inventory_location_close() from public, anon, authenticated;

create trigger guard_inventory_location_close
  before update of is_active on public.inventory_locations
  for each row execute function public.guard_inventory_location_close();

-- Goods can still arrive at a closed place without the dealer choosing it (a returned order goes back to where it was
-- taken from). The place opens again, so the stock stays visible.
create function public.reopen_stocked_location()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.inventory_locations set is_active = true where id = new.location_id and not is_active;
  return null;
end;
$$;
revoke execute on function public.reopen_stocked_location() from public, anon, authenticated;

create trigger reopen_stocked_location
  after insert or update of quantity on public.inventory_stock
  for each row when (new.quantity > 0) execute function public.reopen_stocked_location();

create or replace function public.receive_purchase(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_status text;
  v_item record;
  v_on_hand numeric;
begin
  select status into v_status from public.inventory_purchases
   where id = p_purchase_id and dealer_id = v_dealer
   for update;
  if v_status is null then
    raise exception 'Purchase not found' using errcode = 'P0002';
  elsif v_status <> 'draft' then
    raise exception 'This purchase is already %', v_status using errcode = '22023';
  elsif not exists (select 1 from public.inventory_purchase_items where purchase_id = p_purchase_id) then
    raise exception 'A purchase needs at least one line' using errcode = '22023';
  end if;

  for v_item in
    select * from public.inventory_purchase_items where purchase_id = p_purchase_id order by product_id, location_id
  loop
    -- A line with no cost says nothing about the price, so the average is left as it is.
    if v_item.unit_cost is not null then
      -- The product row is locked first, so two receipts of one product average one after the other.
      perform 1 from public.inventory_products where id = v_item.product_id for no key update;
      select coalesce(sum(quantity), 0) into v_on_hand
        from public.inventory_stock where product_id = v_item.product_id;
      update public.inventory_products
         set cost_price = case
               when cost_price is null or v_on_hand = 0 then v_item.unit_cost
               else round((v_on_hand * cost_price + v_item.quantity * v_item.unit_cost) / (v_on_hand + v_item.quantity), 2)
             end
       where id = v_item.product_id;
    end if;
    perform public.inventory_apply_movement(
      v_dealer, v_item.product_id, v_item.location_id, 'in', 'PURCHASE', v_item.quantity, null, v_dealer,
      p_purchase_id => p_purchase_id);
  end loop;

  update public.inventory_purchases set status = 'received', received_at = now() where id = p_purchase_id;
end;
$$;
