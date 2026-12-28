-- Plan W1 (docs/plan-warehouse.md, D30): a dealer can undo a stock entry they just saved.
--
-- Undo never edits or deletes the ledger. It writes the opposite movement under the same source, so sales totals and the
-- SRDS §25 reconciliation net to what really happened, and it points back at the entry it reverses (reversal_of). Only
-- the dealer's own hand entries and transfers, within 24 hours: a marketplace order and a received purchase each have
-- their own flow, and an old mistake is corrected with a count, where a reason is asked for.

alter table public.inventory_movements
  add column reversal_of uuid references public.inventory_movements (id) on delete cascade;

-- One undo per entry, however often the request is repeated or raced.
create unique index inventory_movements_reversal_once_idx
  on public.inventory_movements (reversal_of) where reversal_of is not null;

create or replace function public.undo_movement(p_movement_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dealer uuid := public.inventory_caller();
  v_entry public.inventory_movements;
  v_part public.inventory_movements;
  v_transfer uuid;
  v_new uuid;
  v_first uuid;
begin
  -- The row lock makes a second undo of the same entry wait, then see the first one.
  select * into v_entry from public.inventory_movements
   where id = p_movement_id and dealer_id = v_dealer
   for update;
  if not found then
    raise exception 'Entry not found' using errcode = 'P0002';
  elsif v_entry.reversal_of is not null then
    raise exception 'An undo cannot be undone' using errcode = '22023';
  elsif v_entry.source in ('ZARAILINK_ORDER', 'ZARAILINK_RETURN', 'PURCHASE') then
    raise exception 'Orders and purchases cannot be undone here' using errcode = '22023';
  elsif v_entry.created_at < now() - interval '24 hours' then
    raise exception 'Only an entry from the last 24 hours can be undone' using errcode = '22023';
  end if;

  if v_entry.transfer_id is not null then
    v_transfer := gen_random_uuid();
    -- Same lock order as transfer_stock, so an undo and a transfer cannot deadlock.
    perform 1 from public.inventory_stock s
     where s.product_id = v_entry.product_id
       and s.location_id in (select location_id from public.inventory_movements where transfer_id = v_entry.transfer_id)
     order by s.location_id for update;
  end if;

  if exists (
    select 1 from public.inventory_movements r
      join public.inventory_movements o on o.id = r.reversal_of
     where o.id = v_entry.id or (v_entry.transfer_id is not null and o.transfer_id = v_entry.transfer_id)
  ) then
    raise exception 'This entry was already undone' using errcode = '22023';
  end if;

  -- A transfer goes back as a whole: the destination's half first, so a shortage there is refused before anything moves.
  for v_part in
    select * from public.inventory_movements m
     where m.dealer_id = v_dealer
       and (m.id = v_entry.id or (v_entry.transfer_id is not null and m.transfer_id = v_entry.transfer_id))
     order by case m.direction when 'in' then 0 else 1 end
  loop
    v_new := public.inventory_apply_movement(
      v_dealer, v_part.product_id, v_part.location_id,
      case v_part.direction when 'in' then 'out' else 'in' end::public.inventory_movement_direction,
      v_part.source, v_part.quantity, 'Undo', v_dealer, p_transfer_id => v_transfer);
    update public.inventory_movements set reversal_of = v_part.id where id = v_new;
    if v_part.id = v_entry.id then
      v_first := v_new;
    end if;
  end loop;
  return v_first;
end;
$$;

revoke execute on function public.undo_movement(uuid) from public, anon;
grant execute on function public.undo_movement(uuid) to authenticated;
