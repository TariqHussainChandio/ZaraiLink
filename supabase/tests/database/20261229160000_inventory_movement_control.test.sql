-- Pair for migration 20261229160000_inventory_movement_control.sql (D30, W4): goods sent and received, stock counts,
-- goods kept for orders, and the place an order leaves from. All private to the dealer; the ledger stays equal to the
-- stock, and on hand plus on the way equals what the dealer owns.
begin;
\ir ../helpers/rls_helpers.inc
select plan(39);

do $$
declare
  a uuid := tests.make_user('UA', 'dealer');
  b uuid := tests.make_user('UB', 'dealer');
  buyer uuid := tests.make_user('BU', 'buyer');
  k text;
begin
  perform tests.approve(array[a, b]);
  foreach k in array array['shop', 'godown', 'shop_b', 'urea', 'dap', 'listing'] loop
    insert into tests.fixtures values (k, gen_random_uuid());
  end loop;
end $$;
grant usage on schema tests to authenticated;
grant select on tests.fixtures to authenticated;

insert into public.inventory_locations (id, dealer_id, name, is_default)
values (tests.fx('shop'), tests.fx('UA'), 'W4 shop', true), (tests.fx('godown'), tests.fx('UA'), 'W4 godown', false),
  (tests.fx('shop_b'), tests.fx('UB'), 'B shop', true);
insert into public.inventory_products (id, dealer_id, sku, name, unit, reorder_threshold)
values (tests.fx('urea'), tests.fx('UA'), 'W4-UREA', 'Urea', 'bag', 1),
  (tests.fx('dap'), tests.fx('UA'), 'W4-DAP', 'DAP', 'bag', 1);
insert into public.listings (id, owner_id, title, price, quantity, status, seller_role, inventory_product_id)
values (tests.fx('listing'), tests.fx('UA'), 'Urea bags', 100, 1, 'active', 'dealer', tests.fx('urea'));

create function tests.as_user(_key text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', tests.fx(_key), 'role', 'authenticated')::text, true);
$$;
create function tests.at(_product text, _place text) returns numeric language sql security definer as $$
  select coalesce((select quantity from public.inventory_stock
                    where product_id = tests.fx(_product) and location_id = tests.fx(_place)), 0);
$$;
create function tests.lines(_urea numeric, _dap numeric) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('product_id', tests.fx(k), 'quantity', q))
    from (values ('urea', _urea), ('dap', _dap)) v(k, q) where q is not null;
$$;
grant execute on all functions in schema tests to authenticated;

select tests.as_user('UA');
set local role authenticated;
select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'in', 'RESTOCK', 100);
select public.record_movement(tests.fx('dap'), tests.fx('godown'), 'in', 'RESTOCK', 20);

-- Sending
select throws_ok(
  format('select public.send_transfer(%L, %L, %L)', tests.fx('godown'), tests.fx('shop'), tests.lines(101, null)),
  'P0001', null, 'more than is there cannot be sent');
select throws_ok(
  format('select public.send_transfer(%L, %L, %L)', tests.fx('godown'), tests.fx('shop_b'), tests.lines(1, null)),
  '42501', null, 'nor to another dealer''s place');
select set_config('tests.t1', public.send_transfer(
  tests.fx('godown'), tests.fx('shop'), tests.lines(50, 10), 'Mazda 1234')::text, true);
select is(tests.at('urea', 'godown'), 50::numeric, 'sending takes the goods out of the godown');
select is(tests.at('urea', 'shop'), 0::numeric, 'and they are not yet in the shop');
select is(
  (select sum(quantity_sent) from public.inventory_transfer_lines where transfer_id = current_setting('tests.t1')::uuid),
  60::numeric, 'they are on the way');
select throws_ok(
  format('update public.inventory_locations set is_active = false where id = %L', tests.fx('shop')),
  '23514', null, 'a place with goods coming to it cannot close');

-- Receiving, with a shortage
select throws_ok(
  format('select public.receive_transfer(%L, %L)', current_setting('tests.t1'), tests.lines(48, 10)),
  '22023', null, 'a shortage needs a reason');
select throws_ok(
  format('select public.receive_transfer(%L, %L)', current_setting('tests.t1'), tests.lines(48, null)),
  '22023', null, 'every line needs an answer');
select throws_ok(
  format('select public.receive_transfer(%L, %L)', current_setting('tests.t1'), tests.lines(51, 10)),
  '22023', null, 'more than was sent cannot arrive');
select lives_ok(
  format('select public.receive_transfer(%L, %L, %L)', current_setting('tests.t1'), tests.lines(48, 10), '2 bags torn'),
  'the goods are received');
select is(tests.at('urea', 'shop'), 48::numeric, 'what arrived is in the shop');
select is(
  (select sum(quantity) from public.inventory_movements where source = 'DAMAGE' and reason = '2 bags torn'),
  2::numeric, 'the missing bags are a loss with the reason');
select throws_ok(
  format('select public.receive_transfer(%L, %L)', current_setting('tests.t1'), tests.lines(48, 10)),
  '22023', null, 'a transfer is received once');
select throws_ok(
  format('select public.undo_movement(%L)',
    (select id from public.inventory_movements where transfer_id = current_setting('tests.t1')::uuid limit 1)),
  '22023', null, 'a received transfer is not undone');

-- Calling a transfer back through undo
select set_config('tests.t2', public.send_transfer(tests.fx('godown'), tests.fx('shop'), tests.lines(5, null))::text, true);
select lives_ok(
  format('select public.undo_movement(%L)',
    (select id from public.inventory_movements where transfer_id = current_setting('tests.t2')::uuid)),
  'undo calls back goods still on the way');
select is(tests.at('urea', 'godown'), 50::numeric, 'and they are in the godown again');
select is(
  (select status from public.inventory_transfers where id = current_setting('tests.t2')::uuid),
  'cancelled', 'the transfer is cancelled');

-- Counting
select set_config('tests.c', public.start_count(tests.fx('godown'))::text, true);
select is(public.start_count(tests.fx('godown'))::text, current_setting('tests.c'), 'a place has one open count');
select is((select count(*)::int from public.inventory_count_lines), 2, 'with a line for each product kept there');
select public.save_count_line(current_setting('tests.c')::uuid, tests.fx('urea'), 47);
select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'out', 'LOCAL_SALE', 4);
select is(tests.at('urea', 'godown'), 46::numeric, 'nothing but the sale changes the stock before posting');
select is(public.post_count(current_setting('tests.c')::uuid), 1, 'posting corrects the one difference');
select is(tests.at('urea', 'godown'), 43::numeric, '3 short at counting time, taken off what is left after the sale');
select is(tests.at('dap', 'godown'), 10::numeric, 'a product not counted is left alone');
select throws_ok(
  format('select public.save_count_line(%L, %L, 1)', current_setting('tests.c'), tests.fx('urea')),
  '22023', null, 'a posted count is closed');

select is(
  (select sum(quantity) from public.inventory_stock),
  (select sum(case when direction = 'in' then quantity else -quantity end) from public.inventory_movements),
  'the places'' stock adds up to the ledger');

-- Orders: what a dealer can sell is what all places hold, and dispatch takes from the chosen one. Shop 48, godown 43.
reset role;
do $$
declare o uuid;
begin
  insert into public.orders (buyer_id, seller_id, delivery_charge, status)
    values (tests.fx('BU'), tests.fx('UA'), 0, 'ready') returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price) values (o, tests.fx('listing'), 60, 100);
  insert into tests.fixtures values ('O1', o);
end $$;
select tests.as_user('UA');
set local role authenticated;

select is(
  (select quantity from public.inventory_reservations() where order_id = tests.fx('O1')), 60::numeric,
  'an accepted order keeps its goods aside');
select throws_ok(
  format('update public.orders set status = ''dispatched'' where id = %L', tests.fx('O1')),
  'P0001', null, 'the default place alone cannot serve it');
select throws_ok(
  format('select public.set_dispatch_location(%L, %L)', tests.fx('O1'), tests.fx('shop_b')),
  '42501', null, 'another dealer''s place cannot be chosen');

-- Make the godown big enough and choose it.
select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'in', 'RESTOCK', 30);
select lives_ok(
  format('select public.set_dispatch_location(%L, %L)', tests.fx('O1'), tests.fx('godown')), 'the godown is chosen');
select lives_ok(
  format('update public.orders set status = ''dispatched'' where id = %L', tests.fx('O1')), 'the order is dispatched');
select is(tests.at('urea', 'godown'), 13::numeric, 'the goods left the godown');
select is(tests.at('urea', 'shop'), 48::numeric, 'and not the shop');
select is((select count(*)::int from public.inventory_reservations()), 0, 'nothing is kept once it has left');
select throws_ok(
  format('select public.set_dispatch_location(%L, %L)', tests.fx('O1'), tests.fx('shop')),
  'P0002', null, 'the place cannot be changed after dispatch');

-- Another dealer
select set_config('tests.t3', public.send_transfer(tests.fx('shop'), tests.fx('godown'), tests.lines(1, null))::text, true);
select tests.as_user('UB');
select is(
  (select count(*)::int from public.inventory_transfers) + (select count(*)::int from public.inventory_counts),
  0, 'another dealer sees no transfers or counts');
select throws_ok(
  format('select public.receive_transfer(%L, %L)', current_setting('tests.t3'), tests.lines(1, null)),
  'P0002', null, 'and cannot receive them');
select throws_ok(
  format('select public.cancel_transfer(%L)', current_setting('tests.t3')), 'P0002', null, 'nor call them back');
select throws_ok(
  format('select public.start_count(%L)', tests.fx('godown')), '42501', null, 'nor count this dealer''s place');

select tests.as_user('BU');
select throws_ok(
  format('select public.set_dispatch_location(%L, %L)', tests.fx('O1'), tests.fx('godown')),
  '42501', null, 'a buyer cannot choose where goods leave from');
reset role;

select * from finish();
rollback;
