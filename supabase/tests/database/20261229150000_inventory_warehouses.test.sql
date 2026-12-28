-- Pair for migration 20261229150000_inventory_warehouses.sql (D30, W3): a minimum per product per place is private to
-- its dealer, drives the low-stock notification there, and the places' stock still adds up to the ledger.
begin;
\ir ../helpers/rls_helpers.inc
select plan(10);

do $$
declare
  a uuid := tests.make_user('UA', 'dealer');
  b uuid := tests.make_user('UB', 'dealer');
begin
  perform tests.approve(array[a, b]);
  insert into tests.fixtures values ('shop', gen_random_uuid()), ('godown', gen_random_uuid()), ('urea', gen_random_uuid()),
    ('shop_b', gen_random_uuid()), ('urea_b', gen_random_uuid());
end $$;
grant usage on schema tests to authenticated;
grant select on tests.fixtures to authenticated;

insert into public.inventory_locations (id, dealer_id, name, is_default)
values (tests.fx('shop'), tests.fx('UA'), 'W3 shop', true), (tests.fx('godown'), tests.fx('UA'), 'W3 godown', false),
  (tests.fx('shop_b'), tests.fx('UB'), 'B shop', true);
insert into public.inventory_products (id, dealer_id, sku, name, unit, reorder_threshold)
values (tests.fx('urea'), tests.fx('UA'), 'W3-UREA', 'Urea', 'bag', 5),
  (tests.fx('urea_b'), tests.fx('UB'), 'W3-UREA', 'Urea', 'bag', 5);

select set_config('request.jwt.claims',
  json_build_object('sub', tests.fx('UA'), 'role', 'authenticated')::text, true);
set local role authenticated;

select lives_ok(
  format('insert into public.inventory_reorder_rules (product_id, location_id, dealer_id, min_quantity)
          values (%L, %L, %L, 50)', tests.fx('urea'), tests.fx('godown'), tests.fx('UA')),
  'a dealer sets a minimum for one of their places');
select throws_ok(
  format('insert into public.inventory_reorder_rules (product_id, location_id, dealer_id, min_quantity)
          values (%L, %L, %L, 1)', tests.fx('urea'), tests.fx('shop_b'), tests.fx('UA')),
  '42501', null, 'not at another dealer''s place');
select throws_ok(
  format('insert into public.inventory_reorder_rules (product_id, location_id, dealer_id, min_quantity)
          values (%L, %L, %L, 1)', tests.fx('urea_b'), tests.fx('shop'), tests.fx('UA')),
  '42501', null, 'nor for another dealer''s product');
select throws_ok(
  format('update public.inventory_reorder_rules set min_quantity = -1 where product_id = %L', tests.fx('urea')),
  '23514', null, 'a minimum cannot be negative');

select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'in', 'RESTOCK', 60);
select public.record_movement(tests.fx('urea'), tests.fx('shop'), 'in', 'RESTOCK', 20);
select public.record_movement(tests.fx('urea'), tests.fx('godown'), 'out', 'LOCAL_SALE', 15);
reset role;
select is(
  (select count(*)::int from public.notifications n
    where n.user_id = tests.fx('UA') and n.type = 'inventory_low_stock'
      and n.payload ->> 'location_id' = tests.fx('godown')::text),
  1, 'falling to 45 under a godown minimum of 50 notifies for the godown');

select set_config('request.jwt.claims',
  json_build_object('sub', tests.fx('UA'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(
  (select sum(quantity) from public.inventory_stock where product_id = tests.fx('urea')),
  (select sum(case when direction = 'in' then quantity else -quantity end)
     from public.inventory_movements where product_id = tests.fx('urea')),
  'the places'' stock adds up to the ledger');

select set_config('request.jwt.claims',
  json_build_object('sub', tests.fx('UB'), 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.inventory_reorder_rules), 0, 'another dealer sees no rules');
update public.inventory_reorder_rules set min_quantity = 1;
delete from public.inventory_reorder_rules;
select throws_ok(
  format('insert into public.inventory_reorder_rules (product_id, location_id, dealer_id, min_quantity)
          values (%L, %L, %L, 1)', tests.fx('urea'), tests.fx('godown'), tests.fx('UB')),
  '42501', null, 'another dealer cannot write a rule on this dealer''s goods');
reset role;
select is(
  (select min_quantity from public.inventory_reorder_rules where product_id = tests.fx('urea')),
  50::numeric, 'and their update and delete touched nothing');

select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
set local role anon;
select throws_ok('select * from public.inventory_reorder_rules', '42501', null, 'a guest has no access at all');

select * from finish();
rollback;
