-- Pair for migrations 20261229170000 and 20261229180000 (D30, W5): lots and expiry, first-expiry-first-out, part
-- receipts, supplier returns. Expired stock is never sold, lots never exceed stock, and all of it is private.
begin;
\ir ../helpers/rls_helpers.inc
select plan(43);

do $$
declare
  a uuid := tests.make_user('UA', 'dealer');
  b uuid := tests.make_user('UB', 'dealer');
  k text;
begin
  perform tests.approve(array[a, b]);
  foreach k in array array['shop', 'godown', 'shop_b', 'urea', 'dap', 'p', 'item_urea', 'item_dap', 'draft'] loop
    insert into tests.fixtures values (k, gen_random_uuid());
  end loop;
end $$;
grant usage on schema tests to authenticated;
grant select on tests.fixtures to authenticated;

insert into public.inventory_locations (id, dealer_id, name, is_default)
values (tests.fx('shop'), tests.fx('UA'), 'W5 shop', true), (tests.fx('godown'), tests.fx('UA'), 'W5 godown', false),
  (tests.fx('shop_b'), tests.fx('UB'), 'B shop', true);
insert into public.inventory_products (id, dealer_id, sku, name, unit, reorder_threshold)
values (tests.fx('urea'), tests.fx('UA'), 'W5-UREA', 'Urea', 'bag', 1),
  (tests.fx('dap'), tests.fx('UA'), 'W5-DAP', 'DAP', 'bag', 1);
insert into public.inventory_purchases (id, dealer_id) values (tests.fx('p'), tests.fx('UA')),
  (tests.fx('draft'), tests.fx('UA'));
insert into public.inventory_purchase_items (id, purchase_id, dealer_id, product_id, location_id, quantity, unit_cost)
values (tests.fx('item_urea'), tests.fx('p'), tests.fx('UA'), tests.fx('urea'), tests.fx('shop'), 100, 10),
  (tests.fx('item_dap'), tests.fx('p'), tests.fx('UA'), tests.fx('dap'), tests.fx('shop'), 10, null);

create function tests.as_user(_key text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', tests.fx(_key), 'role', 'authenticated')::text, true);
$$;
create function tests.at(_place text) returns numeric language sql security definer as $$
  select coalesce((select quantity from public.inventory_stock
                    where product_id = tests.fx('urea') and location_id = tests.fx(_place)), 0);
$$;
create function tests.lot(_lot text, _place text) returns numeric language sql security definer as $$
  select coalesce((select sum(s.quantity) from public.inventory_batch_stock s
                     join public.inventory_batches b on b.id = s.batch_id
                    where b.lot_number = _lot and s.location_id = tests.fx(_place)), 0);
$$;
create function tests.sellable() returns numeric language sql security definer as $$
  select public.inventory_sellable(tests.fx('urea'), tests.fx('UA'));
$$;
create function tests.line(_item text, _quantity numeric, _lot text default null, _days int default null)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('item_id', tests.fx(_item), 'quantity', _quantity, 'lot_number', _lot,
    'expiry_date', current_date + _days));
$$;
grant execute on all functions in schema tests to authenticated;

select tests.as_user('UA');
set local role authenticated;

-- Part receipts
select is(public.receive_purchase_lines(tests.fx('p'), tests.line('item_urea', 40, 'L1', 20)), 'part_received',
  'part of a purchase can arrive');
select is(tests.at('shop'), 40::numeric, 'and only that part is in stock');
select is(tests.lot('L1', 'shop'), 40::numeric, 'under its lot');
select throws_ok(
  format('select public.receive_purchase_lines(%L, %L)', tests.fx('p'), tests.line('item_urea', 61)),
  '22023', null, 'more than is still due is refused');
select throws_ok(
  format('select public.receive_purchase_lines(%L, %L)', tests.fx('p'), tests.line('item_urea', 1, 'OLD', -5)),
  '22023', null, 'goods already expired are not received');
select throws_ok(
  format('select public.receive_purchase_lines(%L, %L)', tests.fx('draft'), tests.line('item_urea', 1)),
  '22023', null, 'a line of another purchase is refused');
select public.receive_purchase_lines(tests.fx('p'), tests.line('item_urea', 30, 'L2', 100));
select public.record_movement(tests.fx('urea'), tests.fx('shop'), 'in', 'RESTOCK', 5);

-- First expiry first out: shop holds L1 40, L2 30 and 5 loose bags.
select set_config('tests.sale', public.record_movement(
  tests.fx('urea'), tests.fx('shop'), 'out', 'LOCAL_SALE', 45)::text, true);
select is(tests.lot('L1', 'shop'), 0::numeric, 'a sale takes the lot that expires first');
select is(tests.lot('L2', 'shop'), 25::numeric, 'then the next one, before loose stock');
select public.undo_movement(current_setting('tests.sale')::uuid);
select is(array[tests.lot('L1', 'shop'), tests.lot('L2', 'shop')], array[40, 30]::numeric[],
  'undoing the sale puts the same lots back');
select public.record_movement(tests.fx('urea'), tests.fx('shop'), 'out', 'DAMAGE', 3, 'torn');
select is(array[tests.lot('L1', 'shop'), tests.lot('L2', 'shop')], array[40, 30]::numeric[],
  'damage takes loose stock first');

-- Lots travel with a transfer. Shop: L1 40, L2 30, loose 2.
select set_config('tests.t', public.send_transfer(tests.fx('shop'), tests.fx('godown'),
  jsonb_build_array(jsonb_build_object('product_id', tests.fx('urea'), 'quantity', 50)))::text, true);
select is(array[tests.lot('L1', 'shop'), tests.lot('L2', 'shop')], array[0, 20]::numeric[],
  'sending takes the earliest lots');
select public.receive_transfer(current_setting('tests.t')::uuid,
  jsonb_build_array(jsonb_build_object('product_id', tests.fx('urea'), 'quantity', 48)), 'torn');
select is(array[tests.lot('L1', 'godown'), tests.lot('L2', 'godown')], array[38, 10]::numeric[],
  'they arrive as the same lots, and the loss comes out of what travelled');
select set_config('tests.t2', public.send_transfer(tests.fx('godown'), tests.fx('shop'),
  jsonb_build_array(jsonb_build_object('product_id', tests.fx('urea'), 'quantity', 4)))::text, true);
select public.cancel_transfer(current_setting('tests.t2')::uuid);
select is(tests.lot('L1', 'godown'), 38::numeric, 'calling goods back restores their lot');

-- Expiry. L1 expired: godown holds 38 expired, 10 of L2; shop 20 of L2 and 2 loose.
reset role;
update public.inventory_batches set expiry_date = current_date - 5 where lot_number = 'L1';
set local role authenticated;
select is(tests.sellable(), 32::numeric, 'expired stock is not available to buyers');
select throws_ok(
  format('select public.record_movement(%L, %L, ''out'', ''LOCAL_SALE'', 11)', tests.fx('urea'), tests.fx('godown')),
  'P0001', null, 'an expired lot cannot be sold');
select throws_ok(
  format('select public.send_transfer(%L, %L, %L)', tests.fx('godown'), tests.fx('shop'),
    jsonb_build_array(jsonb_build_object('product_id', tests.fx('urea'), 'quantity', 11))),
  'P0001', null, 'nor sent to another place');
select lives_ok(
  format('select public.record_movement(%L, %L, ''out'', ''LOCAL_SALE'', 4)', tests.fx('urea'), tests.fx('godown')),
  'the good lot beside it can');
select is(array[tests.lot('L1', 'godown'), tests.lot('L2', 'godown')], array[38, 6]::numeric[],
  'and the expired one is untouched');

-- Removing expired stock
select throws_ok(
  format('select public.remove_expired_stock(%L, %L)',
    (select id from public.inventory_batches where lot_number = 'L2'), tests.fx('godown')),
  '22023', null, 'a good lot cannot be written off as expired');
select tests.as_user('UB');
select throws_ok(
  format('select public.remove_expired_stock(%L, %L)',
    (select tests.fx('urea')), tests.fx('godown')),
  'P0002', null, 'an unknown lot is not found');
select tests.as_user('UA');
select set_config('tests.l1', (select id from public.inventory_batches where lot_number = 'L1')::text, true);
select tests.as_user('UB');
select throws_ok(
  format('select public.remove_expired_stock(%L, %L)', current_setting('tests.l1'), tests.fx('godown')),
  'P0002', null, 'another dealer cannot remove it');
select is((select count(*) from public.inventory_batches), 0::bigint, 'another dealer sees no lots');
select is((select count(*) from public.inventory_batch_stock), 0::bigint, 'nor where they are');
select is((select count(*) from public.inventory_movement_batches), 0::bigint, 'nor what moved');
select is((select count(*) from public.inventory_purchase_receipts), 0::bigint, 'nor what arrived');
select throws_ok(
  format('select public.receive_purchase_lines(%L, %L)', tests.fx('p'), tests.line('item_urea', 1)),
  'P0002', null, 'nor receives on the purchase');
select throws_ok(
  format('select public.return_to_supplier(%L, %L, %L, 1, ''x'')', tests.fx('p'), tests.fx('urea'), tests.fx('shop')),
  'P0002', null, 'nor returns from it');
select throws_ok(format('select public.close_purchase(%L)', tests.fx('p')), 'P0002', null, 'nor closes it');
select tests.as_user('UA');
select throws_ok(
  'update public.inventory_batch_stock set quantity = 0', '42501', null, 'lots change only with stock');
select set_config('tests.removed', public.remove_expired_stock(
  current_setting('tests.l1')::uuid, tests.fx('godown'))::text, true);
select is(array[tests.lot('L1', 'godown'), tests.at('godown')], array[0, 6]::numeric[],
  'removing expired stock takes that lot out');
select is(
  (select source::text from public.inventory_movements where id = current_setting('tests.removed')::uuid), 'EXPIRY',
  'recorded as expiry');
select public.undo_movement(current_setting('tests.removed')::uuid);
select is(tests.lot('L1', 'godown'), 38::numeric, 'and it can be undone');

-- Returns to the supplier. 70 urea arrived.
select throws_ok(
  format('select public.return_to_supplier(%L, %L, %L, 5, '''')', tests.fx('p'), tests.fx('urea'), tests.fx('godown')),
  '22023', null, 'a return needs a reason');
select throws_ok(
  format('select public.return_to_supplier(%L, %L, %L, 71, ''bad'')', tests.fx('p'), tests.fx('urea'), tests.fx('shop')),
  '22023', null, 'no more goes back than arrived');
select set_config('tests.ret', public.return_to_supplier(
  tests.fx('p'), tests.fx('urea'), tests.fx('godown'), 38, 'expired on arrival')::text, true);
select is(array[tests.lot('L1', 'godown'), tests.at('godown')], array[0, 6]::numeric[],
  'expired goods can go back, out of the lot of that purchase');
select throws_ok(
  format('select public.return_to_supplier(%L, %L, %L, 33, ''bad'')', tests.fx('p'), tests.fx('urea'), tests.fx('shop')),
  '22023', null, 'what already went back cannot go again');
select public.undo_movement(current_setting('tests.ret')::uuid);
select is(tests.lot('L1', 'godown'), 38::numeric, 'an undone return is back in its lot');

-- Closing and receiving the rest
select public.receive_purchase(tests.fx('p'));
select is(
  (select array_agg(quantity_received order by quantity) from public.inventory_purchase_items
    where purchase_id = tests.fx('p')),
  array[10, 100]::numeric[], 'receiving whole takes what is still due');
select is((select status from public.inventory_purchases where id = tests.fx('p')), 'received', 'and closes it');
select throws_ok(format('select public.close_purchase(%L)', tests.fx('p')), '22023', null,
  'a received purchase has nothing to close');
select is((select count(*) from public.inventory_purchase_receipts), 4::bigint, 'each delivery is on record');
select is(
  (select bool_and(balanced) from public.inventory_reconciliation()), true,
  'the ledger still equals the stock');
reset role;
select is(
  (select count(*) from (
     select s.product_id, s.location_id
       from public.inventory_stock s
       join public.inventory_batches b on b.product_id = s.product_id
       join public.inventory_batch_stock bs on bs.batch_id = b.id and bs.location_id = s.location_id
      group by s.product_id, s.location_id, s.quantity
     having sum(bs.quantity) > s.quantity) x),
  0::bigint, 'lots never exceed the stock they describe');

select * from finish();
rollback;
