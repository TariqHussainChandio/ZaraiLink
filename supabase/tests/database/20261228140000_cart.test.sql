-- O5 (20261228140000_cart.sql): the cart is its owner's alone, and each line is checked against the listing.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

create function tests.add(who text, listing text, q int default 1) returns text language sql as $$
  select format('insert into public.cart_items (user_id, listing_id, quantity, seen_price) values (%L, %L, %s, 1)',
                tests.fx(who), tests.fx(listing), q);
$$;
create function tests.merge(listing text, q int) returns text language sql as $$
  select format('select public.merge_cart(%L)', jsonb_build_array(jsonb_build_object('listing_id', tests.fx(listing), 'quantity', q)));
$$;
create function tests.line(who text) returns text language sql as $$
  select format('select 1 from public.cart_lines() where listing_id = %L and coalesce(problem, ''ok'') = %L',
                tests.fx('L1'), who);
$$;
grant execute on function tests.line(text) to authenticated;

select tests.expect(tests.fx('B'), tests.add('B', 'L1', 2), 'n:1', 'a buyer adds a listing');
select is((select seen_price from public.cart_items where user_id = tests.fx('B')), 100::numeric,
  'the database stamps the price, whatever the client sends');
select tests.expect(tests.fx('B'), tests.add('B2', 'L1'), 'err:42501', 'nobody fills another''s cart');
select tests.expect(tests.fx('B'), tests.add('B', 'L2'), 'err:42501', 'a hidden listing cannot be added');
select tests.expect(tests.fx('F'), tests.add('F', 'L1'), 'err:42501', 'a seller does not buy their own listing');
select tests.expect(tests.fx('E'), tests.add('E', 'L1'), 'err:42501', 'an expert does not buy (D9)');
select tests.expect(tests.fx('S'), tests.add('S', 'L1'), 'err:42501', 'a suspended account adds nothing');
select tests.expect(null, 'select 1 from public.cart_items', 'err:42501', 'anon reads no cart');
select tests.expect(tests.fx('B2'), 'select 1 from public.cart_items', 'rows:0', 'another buyer reads nothing');
select tests.expect(tests.fx('F'), 'select 1 from public.cart_items', 'rows:0', 'nor does the seller');
select tests.expect(tests.fx('B2'), 'delete from public.cart_items', 'n:0', 'another buyer removes nothing');
select tests.expect(tests.fx('B2'), 'select 1 from public.cart_lines()', 'rows:0', 'cart_lines shows only the caller''s');

select tests.expect(tests.fx('B'), tests.line('ok'), 'rows:1', 'a good line has no problem');
update public.listings set price = 120 where id = tests.fx('L1');
select tests.expect(tests.fx('B'), tests.line('price_changed'), 'rows:1', 'a changed price is said');
select tests.expect(tests.fx('B'), 'update public.cart_items set seen_price = 0', 'n:1', 'accepting the new price');
select is((select seen_price from public.cart_items where user_id = tests.fx('B')), 120::numeric, 'stamps the current one');
select tests.expect(tests.fx('B'), tests.line('ok'), 'rows:1', 'and clears the warning');
update public.listings set quantity = 1 where id = tests.fx('L1');
select tests.expect(tests.fx('B'), tests.line('not_enough'), 'rows:1', 'more than is left is said without the figure');
update public.listings set status = 'inactive' where id = tests.fx('L1');
select tests.expect(tests.fx('B'), tests.line('unavailable'), 'rows:1', 'a hidden listing is unavailable');
update public.listings set status = 'active', quantity = 10 where id = tests.fx('L1');

select tests.expect(tests.fx('B'), tests.merge('L1', 1), 'rows:1', 'a guest line merges');
select is((select quantity from public.cart_items where user_id = tests.fx('B')), 2, 'the larger quantity stays');
select tests.expect(tests.fx('B'), tests.merge('L1', 5), 'rows:1', 'a larger guest line');
select is((select quantity from public.cart_items where user_id = tests.fx('B')), 5, 'raises it');
select tests.expect(tests.fx('B'), tests.merge('L2', 1), 'rows:1', 'a hidden listing is left out quietly');
select is((select count(*)::int from public.cart_items where user_id = tests.fx('B')), 1, 'and not added');

select tests.expect(tests.fx('B'), format(
  'select * from public.place_orders(%L, %L, %L, null)',
  jsonb_build_array(jsonb_build_object('listing_id', tests.fx('L1'), 'quantity', 1)),
  jsonb_build_object('fulfilment', 'pickup', 'contact_phone', '+923001234567'), 'k-cart'), 'rows:1', 'checkout');
select is((select count(*)::int from public.cart_items where user_id = tests.fx('B')), 0, 'ordered lines leave the cart');

select * from finish();
rollback;
