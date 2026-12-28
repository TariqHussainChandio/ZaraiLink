-- O3 (20261228110000_order_payments.sql): an online order is the buyer's until paid; change of method; code limits.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- An order of 1 x L1 from farmer F to buyer B awaiting payment, built as the owner.
create function tests.unpaid(k text, age interval default '0') returns void language plpgsql as $$
declare o uuid;
begin
  insert into public.orders (buyer_id, seller_id, delivery_charge, status, created_at)
    values (tests.fx('B'), tests.fx('F'), 0, 'awaiting_payment', now() - age) returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price) values (o, tests.fx('L1'), 1, 100);
  insert into tests.fixtures values (k, o);
end $$;
-- A sandbox payment for it, already given a code (`age` ago).
create function tests.with_code(k text, p text, age interval default '0') returns void language plpgsql as $$
declare i uuid;
begin
  insert into public.payments (order_id, buyer_id, amount, method, provider, status)
    values (tests.fx(k), tests.fx('B'), 100, 'jazzcash', 'sandbox', 'processing') returning id into i;
  insert into public.payment_transactions (payment_id, event_type, payload, created_at)
    values (i, 'sandbox_authorised', '{"scenario":"success"}', now() - age);
  insert into tests.fixtures values (p, i);
end $$;
create function tests.status(k text) returns text language sql as $$
  select status::text from public.orders where id = tests.fx(k);
$$;
create function tests.pay_status(p text) returns text language sql as $$
  select status::text from public.payments where id = tests.fx(p);
$$;
create function tests.seen(k text, t text default 'orders', col text default 'id') returns text language sql as $$
  select format('select 1 from public.%I where %I = %L', t, col, tests.fx(k));
$$;
create function tests.change(k text, m text) returns text language sql as $$
  select format('select public.change_payment_method(%L, %L)', tests.fx(k), m);
$$;
grant execute on function tests.status(text), tests.pay_status(text), tests.seen(text, text, text),
  tests.change(text, text), tests.fx(text) to authenticated;

select tests.unpaid('U');
select tests.unpaid('U2');
select tests.unpaid('U3');
select tests.unpaid('OLD', '31 minutes');

-- hidden from the seller until paid ----------------------------------------
select tests.expect(tests.fx('B'), tests.seen('U'), 'rows:1', 'the buyer sees their unpaid order');
select tests.expect(tests.fx('F'), tests.seen('U'), 'rows:0', 'the seller does not');
select tests.expect(tests.fx('F'), tests.seen('U', 'order_items', 'order_id'), 'rows:0', 'nor its lines');
select tests.expect(tests.fx('F'), tests.seen('U', 'order_status_history', 'order_id'), 'rows:0', 'nor its history');
select is((select count(*)::int from public.notifications where payload ->> 'order_id' = tests.fx('U')::text
           and user_id = tests.fx('F')), 0, 'and is not told about it');
select tests.expect(tests.fx('F'), format('update public.orders set status = %L where id = %L', 'confirmed', tests.fx('U')),
  'n:0', 'so cannot accept it');
select is((select submitted_at from public.orders where id = tests.fx('U')), null, 'it has not been submitted');
select is((select deadline_at(o) - o.created_at from public.orders o where id = tests.fx('U')), interval '30 minutes',
  'the buyer has 30 minutes');

-- paying submits it
select tests.with_code('U', 'P1');
select tests.expect(tests.fx('F'), tests.seen('P1', 'payments'), 'rows:0', 'the seller does not see the open payment');
update public.payments set status = 'successful' where id = tests.fx('P1');
select is(tests.status('U'), 'pending', 'paid: the order goes to the seller');
select isnt((select submitted_at from public.orders where id = tests.fx('U')), null, 'paid: stamped');
select tests.expect(tests.fx('F'), tests.seen('U'), 'rows:1', 'paid: the seller sees it');
select is((select type::text from public.notifications where payload ->> 'order_id' = tests.fx('U')::text
           and user_id = tests.fx('F')), 'order_new', 'paid: the seller is told of a new order, once');
select tests.expect(tests.fx('B'), tests.change('U', 'cod'), 'err:23514', 'no change of method once paid');

-- change of method ---------------------------------------------------------
select tests.with_code('U2', 'P2');
select tests.expect(tests.fx('F'), tests.change('U2', 'cod'), 'err:42501', 'change: not the seller');
select tests.expect(tests.fx('B2'), tests.change('U2', 'cod'), 'err:42501', 'change: not a stranger');
select tests.expect(tests.fx('B'), tests.change('U2', 'cheque'), 'err:22023', 'change: a known method only');
select tests.expect(tests.fx('B'), tests.change('U2', 'card'), 'rows:1', 'change: to another online method');
select is(tests.pay_status('P2'), 'cancelled', 'change: the old payment is closed');
select is(tests.status('U2'), 'awaiting_payment', 'change: still unpaid');
select tests.expect(tests.fx('B'), tests.change('U2', 'cod'), 'rows:1', 'change: to cash on delivery');
select is(tests.status('U2'), 'pending', 'cash on delivery sends it to the seller');
select is((select count(*)::int from public.payments where order_id = tests.fx('U2') and status = 'pending'), 1,
  'one open payment');

-- 30 minutes ---------------------------------------------------------------
select tests.expect(tests.fx('B'), tests.change('OLD', 'cod'), 'err:23514', 'late: no change of method');
select tests.expect(tests.fx('B'), format(
  'insert into public.payments (order_id, buyer_id, amount, method, provider) values (%L, %L, 1, %L, %L)',
  tests.fx('OLD'), tests.fx('B'), 'card', 'sandbox'), 'err:23514', 'late: no new payment');
select tests.with_code('OLD', 'P_OLD');
select throws_ok(format('select public.settle_sandbox_payment(%L, %L, %L, %L, null)',
  tests.fx('P_OLD'), tests.fx('B'), 'successful', 'TXN1'), '23514', null, 'late: the gateway settles nothing');
select public.run_order_deadlines();
select is(tests.status('OLD'), 'expired', 'late: the job expires it');
select is(tests.pay_status('P_OLD'), 'cancelled', 'late: and closes its payment');
select tests.expect(tests.fx('F'), tests.seen('OLD'), 'rows:0', 'late: the seller never sees it');

-- buyer cancels an unpaid order, without a reason
select tests.expect(tests.fx('B'), format('update public.orders set status = %L where id = %L', 'cancelled', tests.fx('U3')),
  'n:1', 'the buyer may give up an unpaid order');
select is((select count(*)::int from public.notifications where payload ->> 'order_id' = tests.fx('U3')::text
           and user_id = tests.fx('F')), 0, 'and the seller hears nothing of it');

-- the code -----------------------------------------------------------------
select tests.unpaid('W');
select tests.with_code('W', 'PW');
select tests.expect(tests.fx('B'), format('select public.record_sandbox_wrong_code(%L, %L)', tests.fx('PW'), tests.fx('B')),
  'err:42501', 'wrong code: only the backend counts');
select is((select public.record_sandbox_wrong_code(tests.fx('PW'), tests.fx('B')) from generate_series(1, 1)), 4,
  'wrong code: four tries left');
select public.record_sandbox_wrong_code(tests.fx('PW'), tests.fx('B')) from generate_series(1, 3);
select is(tests.pay_status('PW'), 'processing', 'four wrong codes: still open');
select is((select public.record_sandbox_wrong_code(tests.fx('PW'), tests.fx('B'))), 0, 'the fifth: none left');
select is(tests.pay_status('PW'), 'failed', 'the fifth fails the payment');
select is(tests.status('W'), 'awaiting_payment', 'the order still waits for a payment');

select tests.unpaid('X');
select tests.with_code('X', 'PX', '11 minutes');
select throws_ok(format('select public.settle_sandbox_payment(%L, %L, %L, %L, null)',
  tests.fx('PX'), tests.fx('B'), 'successful', 'TXN2'), '23514', null, 'an old code settles nothing');
select lives_ok(format('select public.start_sandbox_payment(%L, %L, %L, %L, %L)',
  tests.fx('PX'), tests.fx('B'), 'jazzcash', '4500', 'success'), 'a new code can be sent');
select ok(not public.sandbox_code_expired(tests.fx('PX')), 'and the new one is in time');

-- The real checkout, as the buyer: an online order and its lines are written while it awaits payment.
select tests.expect(tests.fx('B'), format(
  'select * from public.place_orders(%L, %L, %L, null)',
  jsonb_build_array(jsonb_build_object('listing_id', tests.fx('L1'), 'quantity', 1)),
  jsonb_build_object('fulfilment', 'pickup', 'contact_phone', '+923001234567',
                     'payment_methods', jsonb_build_object(tests.fx('F')::text, 'jazzcash')),
  'k-online'), 'rows:1', 'checkout with an online method places the order');
select is((select status::text from public.orders where checkout_key = 'k-online'), 'awaiting_payment',
  'and it waits for the payment');
select is((select count(*)::int from public.order_items i join public.orders o on o.id = i.order_id
            where o.checkout_key = 'k-online'), 1, 'with its line');

-- an accepted order is paid in cash (O6 verification) ------------------------
select tests.unpaid('ACC');
update public.orders set status = 'pending' where id = tests.fx('ACC');
update public.orders set status = 'confirmed' where id = tests.fx('ACC');
select tests.expect(tests.fx('B'), tests.change('ACC', 'jazzcash'), 'err:23514', 'accepted: no switch to an online method');
select tests.expect(tests.fx('B'), format(
  'insert into public.payments (order_id, buyer_id, amount, method, provider) values (%L, %L, 1, %L, %L)',
  tests.fx('ACC'), tests.fx('B'), 'jazzcash', 'sandbox'), 'err:23514', 'accepted: nor a new online payment');
select tests.expect(tests.fx('B'), tests.change('ACC', 'cod'), 'rows:1', 'accepted: cash is still a choice');

-- the gateway is not the buyer's to name
select tests.unpaid('PROV');
select tests.expect(tests.fx('B'), format(
  'insert into public.payments (order_id, buyer_id, amount, method, provider) values (%L, %L, 1, %L, %L)',
  tests.fx('PROV'), tests.fx('B'), 'card', 'manual'), 'n:1', 'an online payment opened directly');
select is((select provider from public.payments where order_id = tests.fx('PROV')), 'sandbox',
  'is the gateway''s to settle, not the seller''s');

-- goods confirmed received close whatever online attempt was left open
select tests.unpaid('LEFT');
select tests.with_code('LEFT', 'P_LEFT');
update public.orders set status = 'dispatched' where id = tests.fx('LEFT');
select tests.expect(tests.fx('B'), format('select public.confirm_receipt(%L)', tests.fx('LEFT')), 'rows:1', 'received');
select is(tests.pay_status('P_LEFT'), 'cancelled', 'the open online attempt is over');
select is((select method::text from public.payments where order_id = tests.fx('LEFT') and status = 'pending'), 'cod',
  'and the seller can record the cash');

select * from finish();
rollback;
