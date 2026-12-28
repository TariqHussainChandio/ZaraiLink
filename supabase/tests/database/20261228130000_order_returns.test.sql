-- O4 (20261228130000_order_returns.sql): failed delivery, returns, refunds, and goods coming back to stock once.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- One line from farmer F to buyer B, already in the given state, built as the owner.
create function tests.order_in(k text, s text, delivered interval default '1 day') returns void language plpgsql as $$
declare o uuid;
begin
  insert into public.orders (buyer_id, seller_id, delivery_charge, status, delivered_at, dispatched_at)
    values (tests.fx('B'), tests.fx('F'), 0, s::public.order_status,
            case when s in ('delivered', 'completed') then now() - delivered end, now() - delivered)
    returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price) values (o, tests.fx('L1'), 2, 100);
  insert into tests.fixtures values (k, o);
end $$;
create function tests.status(k text) returns text language sql as $$
  select status::text from public.orders where id = tests.fx(k);
$$;
create function tests.return_status(k text) returns text language sql as $$
  select status from public.order_returns where order_id = tests.fx(k);
$$;
create function tests.stock() returns numeric language sql as $$
  select quantity::numeric from public.listings where id = tests.fx('L1');
$$;
create function tests.call(f text, k text, args text default '') returns text language sql as $$
  select format('select public.%I(%L%s)', f, tests.fx(k), args);
$$;
create function tests.move(k text, s text, reason text default null) returns text language sql as $$
  select format('update public.orders set status = %L, status_reason = %L where id = %L', s, reason, tests.fx(k));
$$;

do $$
begin
  perform tests.order_in('FAIL', 'dispatched');
  perform tests.order_in('CONTEST', 'dispatched');
  perform tests.order_in('RET', 'delivered');
  perform tests.order_in('REFUSE', 'completed');
  perform tests.order_in('OLD', 'completed', '8 days');
  perform tests.order_in('WAIT', 'delivered', '4 days');
  perform tests.order_in('BANK', 'dispatched');
  insert into public.payments (order_id, buyer_id, amount, method, provider, status)
    values (tests.fx('RET'), tests.fx('B'), 200, 'cod', 'manual', 'successful'),
           (tests.fx('WAIT'), tests.fx('B'), 200, 'cod', 'manual', 'successful'),
           (tests.fx('FAIL'), tests.fx('B'), 200, 'cod', 'manual', 'pending'),
           (tests.fx('BANK'), tests.fx('B'), 200, 'bank_transfer', 'manual', 'pending');
end $$;

-- ── delivery failed (D25) ────────────────────────────────────────────────
select tests.expect(tests.fx('B'), tests.move('FAIL', 'delivery_failed', 'nobody home'), 'err:42501', 'the buyer cannot say a delivery failed');
select tests.expect(tests.fx('F'), tests.move('FAIL', 'delivery_failed', '  '), 'err:23514', 'a failed delivery needs a reason');
select tests.expect(tests.fx('F'), tests.move('FAIL', 'delivery_failed', 'nobody home'), 'n:1', 'the seller says the delivery failed');
select tests.expect(tests.fx('F'), tests.move('CONTEST', 'delivery_failed', 'wrong address'), 'n:1', 'a second failed delivery');
select tests.expect(tests.fx('B'), tests.move('CONTEST', 'disputed', 'nobody came'), 'n:1', 'the buyer contests a failed delivery');
select tests.expect(tests.fx('F2'), tests.call('receive_returned_goods', 'FAIL', ', true'), 'err:42501', 'another seller cannot receive the goods');
select tests.expect(tests.fx('B'), tests.call('receive_returned_goods', 'FAIL', ', true'), 'err:42501', 'the buyer cannot receive the goods');
select tests.expect(null, tests.call('receive_returned_goods', 'FAIL', ', true'), 'err:42501', 'anon cannot call it');

create temp table before_stock as select tests.stock() as q;
grant select on before_stock to authenticated;
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'FAIL', ', true'), 'rows:1', 'the seller has the goods back');
select is(tests.status('FAIL'), 'returned', 'the order is returned');
select is(tests.stock(), (select q + 2 from before_stock), 'resellable goods are back on the listing');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'FAIL', ', true'), 'err:23514', 'goods are received once');
select is(tests.stock(), (select q + 2 from before_stock), 'and stock is added once');
select is((select status::text from public.payments where order_id = tests.fx('FAIL')), 'cancelled', 'unpaid cash is no longer owed');

select tests.expect(tests.fx('F'), tests.move('BANK', 'delivery_failed', 'nobody home'), 'n:1', 'a failed delivery on a bank transfer');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'BANK', ', true'), 'rows:1', 'its goods come back');
select is((select status::text from public.payments where order_id = tests.fx('BANK')), 'cancelled', 'an unsent transfer is no longer owed');

-- ── returns (D24) ────────────────────────────────────────────────────────
select tests.expect(tests.fx('F'), tests.call('request_return', 'RET', ', ''broken'''), 'err:42501', 'the seller cannot ask for a return');
select tests.expect(tests.fx('B2'), tests.call('request_return', 'RET', ', ''broken'''), 'err:42501', 'another buyer cannot ask');
select tests.expect(tests.fx('B'), tests.call('request_return', 'RET', ', ''  '''), 'err:23514', 'a return needs a reason');
select tests.expect(tests.fx('B'), tests.call('request_return', 'OLD', ', ''late'''), 'err:23514', 'no return after 7 days');
select tests.expect(tests.fx('B'), tests.call('request_return', 'CONTEST', ', ''x'''), 'err:23514', 'only a delivered order can be returned');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'RET', ', true'), 'err:23514', 'nothing is expected back yet');
select tests.expect(tests.fx('B'), tests.call('request_return', 'RET', ', ''broken'''), 'rows:1', 'the buyer asks to return');
select tests.expect(tests.fx('B'), tests.call('request_return', 'RET', ', ''again'''), 'err:23514', 'once per order');

select tests.expect(tests.fx('B'), 'select 1 from public.order_returns where order_id = ' || tests.l('RET'), 'rows:1', 'the buyer reads the return');
select tests.expect(tests.fx('F'), 'select 1 from public.order_returns where order_id = ' || tests.l('RET'), 'rows:1', 'so does the seller');
select tests.expect(tests.fx('B2'), 'select 1 from public.order_returns where order_id = ' || tests.l('RET'), 'rows:0', 'another buyer does not');
select tests.expect(tests.fx('B'), 'update public.order_returns set status = ''approved'' where order_id = ' || tests.l('RET'), 'err:42501', 'no client writes a return');

select tests.expect(tests.fx('B'), tests.call('request_return', 'WAIT', ', ''damp'''), 'rows:1', 'a second return');
update public.orders set delivered_at = now() - interval '4 days' where id = tests.fx('WAIT');
select public.run_order_deadlines();
select is(tests.status('WAIT'), 'delivered', 'an open return stops the order completing itself');

select tests.expect(tests.fx('B'), tests.call('decide_return', 'RET', ', true'), 'err:42501', 'the buyer cannot approve their own return');
select tests.expect(tests.fx('F'), tests.call('decide_return', 'RET', ', true'), 'rows:1', 'the seller approves');
select tests.expect(tests.fx('F'), tests.call('decide_return', 'RET', ', true'), 'err:23514', 'answered once');
select tests.expect(tests.fx('B'), tests.call('request_return', 'REFUSE', ', ''stale'''), 'rows:1', 'a return on a completed order');
select tests.expect(tests.fx('F'), tests.call('decide_return', 'REFUSE', ', false'), 'err:23514', 'a refusal needs a reason');
select tests.expect(tests.fx('F'), tests.call('decide_return', 'REFUSE', ', false, ''it was fine'''), 'rows:1', 'the seller refuses');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'REFUSE', ', true'), 'err:23514', 'a refused return brings nothing back');
select tests.expect(tests.fx('B'), tests.move('REFUSE', 'disputed', 'it was not fine'), 'n:1', 'the buyer takes a refused return to the admin');

update before_stock set q = tests.stock();
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'RET', ', null'), 'err:23514', 'resellable or not must be said');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'RET', ', false'), 'rows:1', 'damaged goods come back');
select is(tests.status('RET'), 'returned', 'returned');
select is(tests.return_status('RET'), 'received', 'the return is closed');
select is(tests.stock(), (select q from before_stock), 'damaged goods do not go back to stock');

-- ── refunds (BR-11: the seller pays the buyer directly) ──────────────────
select tests.expect(tests.fx('F'), tests.call('record_refund', 'FAIL', ', 200, ''cash'''), 'err:23514', 'no refund when nothing was paid');
select tests.expect(tests.fx('B'), tests.call('record_refund', 'RET', ', 200, ''cash'''), 'err:42501', 'the buyer cannot record a refund');
select tests.expect(tests.fx('F'), tests.call('record_refund', 'RET', ', 201, ''cash'''), 'err:23514', 'not more than the total');
select tests.expect(tests.fx('F'), tests.call('record_refund', 'RET', ', ''NaN'', ''cash'''), 'err:23514', 'not NaN');
select tests.expect(tests.fx('B'), tests.call('confirm_refund', 'RET'), 'err:23514', 'nothing to confirm yet');
select tests.expect(tests.fx('F'), tests.call('record_refund', 'RET', ', 200, ''cash'''), 'rows:1', 'the seller records the refund');
select tests.expect(tests.fx('F'), tests.call('record_refund', 'RET', ', 200, ''cash'''), 'err:23514', 'once');
select tests.expect(tests.fx('F'), tests.call('confirm_refund', 'RET'), 'err:42501', 'the seller cannot confirm it');
select tests.expect(tests.fx('B2'), 'select 1 from public.order_refunds where order_id = ' || tests.l('RET'), 'rows:0', 'another buyer cannot read it');
select tests.expect(tests.fx('B'), tests.call('confirm_refund', 'RET'), 'rows:1', 'the buyer confirms it');
select is((select status::text from public.payments where order_id = tests.fx('RET')), 'refunded', 'the payment reads refunded');

-- ── an inventory product (SRDS §21, §25) ─────────────────────────────────
do $$
declare o uuid; i uuid;
begin
  perform public.inventory_apply_movement(tests.fx('D'), tests.fx('INV1'), tests.fx('DS1'), 'in', 'RESTOCK', 4, null, tests.fx('D'));
  insert into public.orders (buyer_id, seller_id, delivery_charge, status)
    values (tests.fx('B'), tests.fx('D'), 0, 'ready') returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price)
    values (o, tests.fx('LD1'), 3, 50) returning id into i;
  insert into tests.fixtures values ('INVO', o), ('INVI', i);
end $$;
create function tests.on_hand() returns numeric language sql as $$
  select sum(quantity) from public.inventory_stock where product_id = tests.fx('INV1');
$$;
select tests.expect(tests.fx('D'), tests.move('INVO', 'dispatched'), 'n:1', 'the dealer dispatches');
select is(tests.on_hand(), 2::numeric, '3 of 5 left the store');
select tests.expect(tests.fx('D'), tests.move('INVO', 'delivery_failed', 'refused at the door'), 'n:1', 'the delivery fails');
select tests.expect(tests.fx('D'), tests.call('receive_returned_goods', 'INVO', ', true'), 'rows:1', 'the dealer has the goods back');
select is(tests.on_hand(), 5::numeric, 'the stock is back');
select is(
  (select count(*)::int from public.inventory_movements where order_item_id = tests.fx('INVI') and source = 'ZARAILINK_RETURN'),
  1, 'one return movement for the line');
select is(
  (select public.inventory_apply_movement(tests.fx('D'), tests.fx('INV1'), tests.fx('DS1'), 'in', 'RESTOCK', 1, null, tests.fx('D')) is not null),
  true, 'other movements still work');
select tests.expect(
  tests.fx('D'),
  format('select public.record_movement(%L, %L, ''in'', ''ZARAILINK_RETURN'', 1)', tests.fx('INV1'), tests.fx('DS1')),
  'err:22023', 'a dealer cannot write a return movement by hand');
select tests.expect(
  tests.fx('D'),
  'select 1 from public.inventory_reconciliation() where not balanced or (product_id = ' || tests.l('INV1')
    || ' and marketplace_sales <> 0)',
  'rows:0', 'reconciliation balances and nets the return out of marketplace sales');

-- ── found by the O6 verification ─────────────────────────────────────────
do $$
begin
  perform tests.order_in('NODEL', 'dispatched');
  perform tests.order_in('STALE', 'delivered');
  perform tests.order_in('BACK', 'dispatched');
end $$;

update public.orders set status = 'delivery_failed' where id = tests.fx('NODEL');
update public.orders set status = 'disputed' where id = tests.fx('NODEL');
update public.orders set status = 'completed' where id = tests.fx('NODEL');
select tests.expect(tests.fx('B'), tests.call('request_return', 'NODEL', ', ''x'''), 'err:23514',
  'nothing delivered: no return window to be inside');

select tests.expect(tests.fx('B'), tests.call('request_return', 'STALE', ', ''damp'''), 'rows:1', 'a return is asked');
update public.orders set status = 'disputed' where id = tests.fx('STALE');
update public.orders set status = 'refunded' where id = tests.fx('STALE');
select tests.expect(tests.fx('F'), tests.call('decide_return', 'STALE', ', true'), 'err:23514',
  'a settled order has no return left to answer');

-- an admin settles a dispute as returned; the goods come back once
select tests.expect(tests.fx('B'), tests.move('BACK', 'disputed', 'wrong grade'), 'n:1', 'the buyer disputes');
select tests.expect(tests.fx('F'), tests.move('BACK', 'returned'), 'err:42501', 'the seller cannot settle it');
select tests.expect(tests.fx('A'), format(
  'update public.orders set status = %L, admin_action_reason = %L where id = %L', 'returned', 'send it back', tests.fx('BACK')),
  'n:1', 'the admin settles it as returned', 'aal2');
update before_stock set q = tests.stock();
select tests.expect(tests.fx('F2'), tests.call('receive_returned_goods', 'BACK', ', true'), 'err:42501', 'not another seller');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'BACK', ', true'), 'rows:1', 'the seller has them back');
select is(tests.stock(), (select q + 2 from before_stock), 'and stock is back');
select tests.expect(tests.fx('F'), tests.call('receive_returned_goods', 'BACK', ', true'), 'err:23514', 'once');
select is(tests.stock(), (select q + 2 from before_stock), 'and only once');

-- unlinking the listing after dispatch does not restock it a second time
do $$
declare o uuid;
begin
  insert into public.orders (buyer_id, seller_id, delivery_charge, status)
    values (tests.fx('B'), tests.fx('D'), 0, 'ready') returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price) values (o, tests.fx('LD1'), 2, 50);
  insert into tests.fixtures values ('INVU', o);
end $$;
select tests.expect(tests.fx('D'), tests.move('INVU', 'dispatched'), 'n:1', 'the dealer dispatches');
create temp table listing_before as select quantity::numeric as q from public.listings where id = tests.fx('LD1');
grant select on listing_before to authenticated;
update public.listings set inventory_product_id = null where id = tests.fx('LD1');
select tests.expect(tests.fx('D'), tests.move('INVU', 'delivery_failed', 'refused'), 'n:1', 'the delivery fails');
select tests.expect(tests.fx('D'), tests.call('receive_returned_goods', 'INVU', ', true'), 'rows:1', 'goods back');
select is(tests.on_hand(), 6::numeric, 'the inventory has them');
select is((select quantity::numeric from public.listings where id = tests.fx('LD1')), (select q from listing_before),
  'and the listing does not get them too');

select * from finish();
rollback;
