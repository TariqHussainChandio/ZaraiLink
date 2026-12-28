-- Pair for migration 20261229140000_inventory_correct.sql (D30, W2): a stocked place cannot be closed, and a purchase
-- keeps the product's cost at the weighted average.
begin;
\ir ../helpers/rls_helpers.inc
select plan(9);

do $$
declare
  a uuid := tests.make_user('UA', 'dealer');
begin
  perform tests.approve(array[a]);
  insert into tests.fixtures values ('shop', gen_random_uuid()), ('godown', gen_random_uuid()), ('urea', gen_random_uuid());
end $$;
grant usage on schema tests to authenticated;
grant select on tests.fixtures to authenticated;

insert into public.inventory_locations (id, dealer_id, name, is_default)
values (tests.fx('shop'), tests.fx('UA'), 'W2 shop', false), (tests.fx('godown'), tests.fx('UA'), 'W2 godown', false);
insert into public.inventory_products (id, dealer_id, sku, name, unit)
values (tests.fx('urea'), tests.fx('UA'), 'W2-UREA', 'Urea', 'bag');

select set_config('request.jwt.claims',
  json_build_object('sub', tests.fx('UA'), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'in', 'RESTOCK', 10);

select throws_ok(
  format('update public.inventory_locations set is_active = false where id = %L', tests.fx('godown')),
  '23514', 'Move the goods out of this place before closing it', 'a place holding stock cannot be closed');

select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'out', 'LOCAL_SALE', 10);
select lives_ok(
  format('update public.inventory_locations set is_active = false where id = %L', tests.fx('godown')),
  'an empty place closes');

select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'in', 'RESTOCK', 2);
select is((select is_active from public.inventory_locations where id = tests.fx('godown')), true,
  'goods arriving at a closed place open it again');

-- Average cost: 2 on hand with no cost yet, then 8 bought at 100.
select public.create_purchase(p_items => jsonb_build_array(jsonb_build_object(
  'product_id', tests.fx('urea'), 'location_id', tests.fx('shop'), 'quantity', 8, 'unit_cost', 100)));
select lives_ok(
  format('select public.receive_purchase((select id from public.inventory_purchases where dealer_id = %L order by created_at desc, id limit 1))', tests.fx('UA')),
  'the purchase is received');
select is((select cost_price from public.inventory_products where id = tests.fx('urea')), 100::numeric,
  'the first known price becomes the cost');

-- 10 on hand at 100, then 10 at 130: 115.
select public.receive_purchase(public.create_purchase(p_items => jsonb_build_array(jsonb_build_object(
  'product_id', tests.fx('urea'), 'location_id', tests.fx('shop'), 'quantity', 10, 'unit_cost', 130))));
select is((select cost_price from public.inventory_products where id = tests.fx('urea')), 115::numeric,
  'the cost is the weighted average');

select public.receive_purchase(public.create_purchase(p_items => jsonb_build_array(jsonb_build_object(
  'product_id', tests.fx('urea'), 'location_id', tests.fx('shop'), 'quantity', 5))));
select is((select cost_price from public.inventory_products where id = tests.fx('urea')), 115::numeric,
  'a line without a cost leaves the average');
select is((select sum(quantity) from public.inventory_stock where product_id = tests.fx('urea')), 25::numeric,
  'every line reached stock');

reset role;
select is(has_function_privilege('authenticated', 'public.guard_inventory_location_close()', 'execute'), false,
  'the guard is not a client function');

select * from finish();
rollback;
