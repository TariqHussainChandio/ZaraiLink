-- O1 (20261227080000_checkout_integrity.sql): the checkout rules, allowed and refused, through PostgREST's role.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- Who buys (B), who sells (F, F2, both farmers), a stranger (B2).
update public.profiles set delivery_charge = 150 where id = tests.fx('F');

create function tests.details(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('delivery_address', '12 Canal Road', 'delivery_city', 'Multan',
    'contact_phone', '+923001234567') || extra;
$$;

create function tests.cart(variadic pairs text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('listing_id', tests.fx(pairs[i]), 'quantity', pairs[i + 1]::numeric))
  from generate_series(1, array_length(pairs, 1), 2) i;
$$;

grant execute on function tests.details(jsonb), tests.cart(text[]) to authenticated;

create function tests.place(items jsonb, details jsonb, key text default null, totals jsonb default null)
returns text language sql as $$
  select format('select * from public.place_orders(%L, %L, %L, %L)', items, details, key, totals);
$$;

grant execute on function tests.place(jsonb, jsonb, text, jsonb) to authenticated;

-- an empty order cannot be committed: fire the deferred check inside this test. First, while no other
-- order waits for it.
select tests.expect(tests.fx('B'),
  format('do $x$ begin insert into public.orders (buyer_id, seller_id, delivery_address, delivery_city, contact_phone) values (%L, %L, %L, %L, %L); set constraints all immediate; end $x$',
    tests.fx('B'), tests.fx('F'), 'empty', 'b', '+923001234567'),
  'err:23514', 'orders: an order with no items is refused at commit');

-- allowed ------------------------------------------------------------------
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '2'), tests.details(), 'key-one'), 'rows:1',
  'place_orders: a buyer places an order');
select is(
  (select row(delivery_charge, delivery_address, contact_phone, fulfilment, total)::text
     from public.orders where checkout_key = 'key-one'),
  row(150.00::numeric(12, 2), '12 Canal Road'::text, '+923001234567'::text, 'delivery'::text, 350.00::numeric(12, 2))::text,
  'place_orders: the seller''s charge, the address and the total are stored');
select ok((select order_number is not null from public.orders where checkout_key = 'key-one'),
  'place_orders: the order is numbered');
select is((select count(*)::int from public.order_items i join public.orders o on o.id = i.order_id
            where o.checkout_key = 'key-one' and i.title is not null and i.unit is not null), 1,
  'order items: the name and unit are copied from the listing');
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '2'), tests.details(), 'key-one'), 'rows:1',
  'place_orders: the same key answers with the same order');
select is((select count(*)::int from public.orders where checkout_key = 'key-one'), 1,
  'place_orders: and places nothing new');
select tests.expect(tests.fx('B'),
  tests.place(tests.cart('L1', '1'), '{"fulfilment":"pickup","contact_phone":"+923001234567"}', 'key-pickup'),
  'rows:1', 'place_orders: collecting needs a phone and no address');
select is((select row(delivery_charge, delivery_address)::text from public.orders where checkout_key = 'key-pickup'),
  row(0.00::numeric(12, 2), null::text)::text, 'place_orders: and carries no delivery charge');

-- refused ------------------------------------------------------------------
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '1'), '{"contact_phone":"+923001234567"}', 'k-no-address'),
  'err:23514', 'place_orders: delivery without an address is refused');
select tests.expect(tests.fx('B'),
  tests.place(tests.cart('L1', '1'), '{"delivery_address":"a","delivery_city":"b"}', 'k-no-phone'),
  'err:23514', 'place_orders: an order without a phone is refused');
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '0'), tests.details(), 'k-zero'), 'err:23514',
  'place_orders: quantity 0 is refused');
select tests.expect(tests.fx('B'), tests.place('[]', tests.details(), 'k-empty'), 'err:23514',
  'place_orders: an empty cart is refused');
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '1', 'L2', '1'), tests.details(), 'k-gone'),
  'err:ZL001', 'place_orders: one unavailable line refuses the whole cart');
select tests.expect(tests.fx('B'),
  tests.place(tests.cart('L1', '1'), tests.details(), 'k-price', jsonb_build_object(tests.fx('F')::text, 100)),
  'err:ZL002', 'place_orders: a total the buyer did not see is refused');
select is((select count(*)::int from public.orders where checkout_key like 'k-%'), 0,
  'place_orders: every refusal left nothing behind');
select tests.expect(null, tests.place(tests.cart('L1', '1'), tests.details(), 'k-anon'), 'err:42501',
  'place_orders: anon cannot call it');

-- two sellers: all of it, or none of it -------------------------------------
with x as (
  insert into public.listings (owner_id, title, price, quantity, unit, status, seller_role)
  values (tests.fx('F2'), 'Second seller', 40, 10, 'kg', 'active', 'farmer') returning id
)
insert into tests.fixtures select 'L3', id from x;
select tests.expect(tests.fx('B'),
  tests.place(tests.cart('L1', '1', 'L3', '1'), tests.details(), 'k-two', jsonb_build_object(tests.fx('F')::text, 250, tests.fx('F2')::text, 1)),
  'err:ZL002', 'two sellers: one seller''s changed total refuses both');
select is((select count(*)::int from public.orders where checkout_key = 'k-two'), 0, 'two sellers: and neither order exists');
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '1', 'L3', '1'), tests.details(), 'key-two'), 'rows:2',
  'two sellers: one order each');

-- direct inserts obey the same rules ----------------------------------------
select tests.expect(tests.fx('B'),
  format('insert into public.orders (buyer_id, seller_id, delivery_charge, delivery_address, delivery_city, contact_phone, order_number) values (%L, %L, 1, %L, %L, %L, 1)',
    tests.fx('B'), tests.fx('F'), 'a', 'b', '+923001234567'),
  'n:1', 'direct insert: accepted...');
select is((select count(*)::int from public.orders where delivery_address = 'a' and delivery_charge = 150
            and order_number <> 1), 1, 'direct insert: ...but with the seller''s charge and its own number');
select tests.expect(tests.fx('B'),
  format('update public.profiles set delivery_charge = 0 where id = %L', tests.fx('F')), 'n:0',
  'delivery charge: a buyer cannot change a seller''s');
select tests.expect(tests.fx('F'),
  format('update public.profiles set delivery_charge = -1 where id = %L', tests.fx('F')), 'err:23514',
  'delivery charge: never negative');

-- an old order takes no more lines
insert into public.orders (buyer_id, seller_id, created_at, checkout_key)
  values (tests.fx('B'), tests.fx('F'), now() - interval '1 minute', 'k-old');
select tests.expect(tests.fx('B'),
  format('insert into public.order_items (order_id, listing_id, quantity, unit_price) select id, %L, 1, 0 from public.orders where checkout_key = %L',
    tests.fx('L1'), 'k-old'),
  'err:23514', 'order items: none are added after the order is placed');

-- who reads the address ------------------------------------------------------
select tests.expect(tests.fx('F'), $$select delivery_address from public.orders where checkout_key = 'key-one'$$,
  'rows:1', 'address: the seller reads it');
select tests.expect(tests.fx('B2'), $$select delivery_address from public.orders where checkout_key = 'key-one'$$,
  'rows:0', 'address: a stranger does not');

-- the database refuses details nobody could use --------------------------------
select tests.expect(tests.fx('B'),
  tests.place(tests.cart('L1', '1'), tests.details(jsonb_build_object('delivery_address', E'\n\t')), 'k-blank'),
  'err:23514', 'place_orders: an address of blank lines is no address');
select tests.expect(tests.fx('B'), tests.place(tests.cart('L1', '1'), tests.details('{"contact_phone":"abc"}'), 'k-abc'),
  'err:23514', 'place_orders: a phone nobody can dial is refused');
select ok((select max(order_number) - min(order_number) = 1 from public.orders where checkout_key = 'key-two'),
  'orders: numbers follow one another');

-- account deletion ------------------------------------------------------------
update public.orders set status = 'completed' where checkout_key = 'key-one';
insert into public.idempotency_keys (user_id, key, endpoint, response_body)
  values (tests.fx('B'), 'pgtap-deleted', 'orders.checkout', '{"delivery_address": "12 Canal Road"}');
select ok(to_regprocedure('public.clear_my_delivery_details()') is null,
  'account deletion: no client can erase delivery details by calling a function');
update auth.users set deleted_at = now() where id = tests.fx('B');
select is((select count(*)::int from public.orders where checkout_key = 'key-one' and contact_phone is null
            and delivery_address is null), 1, 'account deletion: a finished order loses the address and phone');
select is((select count(*)::int from public.orders where checkout_key = 'key-pickup' and contact_phone is null), 0,
  'account deletion: an open order keeps them');
select is((select count(*)::int from public.idempotency_keys where user_id = tests.fx('B')), 0,
  'account deletion: stored replies, which hold the address, are removed');
update public.orders set status = 'cancelled' where checkout_key = 'key-pickup';
select is((select count(*)::int from public.orders where checkout_key = 'key-pickup' and contact_phone is null), 1,
  'account deletion: an order finishing later loses them then');

select * from finish();
rollback;
