-- O2 (20261228090000_order_lifecycle.sql): the whole cycle, each move by the right person and refused to the wrong one.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- An order of 1 x L1 from farmer F to buyer B in the given status, built as the owner.
create function tests.new_order(k text, s text, age interval default '0') returns void language plpgsql as $$
declare o uuid;
begin
  insert into public.orders (buyer_id, seller_id, delivery_charge, status, created_at, dispatched_at, delivered_at)
    values (tests.fx('B'), tests.fx('F'), 0, s::public.order_status, now() - age,
            case when s in ('dispatched', 'delivered', 'completed') then now() - age end,
            case when s in ('delivered', 'completed') then now() - age end)
    returning id into o;
  insert into public.order_items (order_id, listing_id, quantity, unit_price) values (o, tests.fx('L1'), 1, 100);
  insert into tests.fixtures values (k, o);
end $$;

create function tests.set_status(k text, s text, why text default null) returns text language sql as $$
  select format('update public.orders set status = %L%s where id = %L', s,
                case when why is null then '' else format(', status_reason = %L', why) end, tests.fx(k));
$$;
create function tests.deliver(k text, cash boolean) returns text language sql as $$
  select format('select public.mark_delivered(%L, %L)', tests.fx(k), cash);
$$;
create function tests.receive(k text) returns text language sql as $$
  select format('select public.confirm_receipt(%L)', tests.fx(k));
$$;
create function tests.status(k text) returns text language sql as $$
  select status::text from public.orders where id = tests.fx(k);
$$;
grant execute on function tests.set_status(text, text, text), tests.deliver(text, boolean), tests.receive(text),
  tests.fx(text) to authenticated;

select tests.new_order(k, s) from (values
  ('P', 'pending'), ('C', 'confirmed'), ('PR', 'processing'), ('R', 'ready'), ('R2', 'ready'),
  ('SH1', 'dispatched'), ('SH2', 'dispatched'), ('SH3', 'dispatched'), ('SH4', 'dispatched'), ('SH5', 'dispatched')) v(k, s);
select tests.new_order('OLD_P', 'pending', '49 hours');
select tests.new_order('OLD_D', 'dispatched', '8 days');
select tests.new_order('OLD_DEL', 'delivered', '4 days');
select tests.new_order('OLD_DEL_UNPAID', 'delivered', '4 days');

-- reasons ------------------------------------------------------------------
select tests.expect(tests.fx('F'), tests.set_status('P', 'rejected'), 'err:23514', 'reject: a reason is required');
select tests.expect(tests.fx('B'), tests.set_status('C', 'cancelled'), 'err:23514', 'cancel: the buyer of an accepted order says why');
select tests.expect(tests.fx('F'), tests.set_status('PR', 'cancelled'), 'err:23514', 'cancel: the seller says why');
select tests.expect(tests.fx('B'), tests.set_status('PR', 'cancelled', 'no longer wanted'), 'err:42501',
  'cancel: not the buyer once it is being prepared');
select tests.expect(tests.fx('F'), tests.set_status('PR', 'cancelled', 'Crop spoiled'), 'n:1', 'cancel: the seller, while processing');
select tests.expect(tests.fx('F'), tests.set_status('R', 'cancelled', 'Crop spoiled'), 'n:1', 'cancel: the seller, once ready');
select is((select status_reason from public.orders where id = tests.fx('R')), 'Crop spoiled', 'cancel: the reason is kept');
select tests.expect(tests.fx('F'), tests.set_status('C', 'processing', 'x'), 'err:23514', 'a forward step takes no reason');
select tests.expect(tests.fx('F'), format('update public.orders set delivered_at = now() where id = %L', tests.fx('SH1')),
  'err:42501', 'the dates are the database''s alone');
select tests.expect(tests.fx('F'), tests.set_status('OLD_P', 'confirmed'), 'err:23514', 'an order past 48 hours is not accepted');

-- delivery -----------------------------------------------------------------
select tests.expect(tests.fx('B'), tests.deliver('SH1', true), 'err:42501', 'mark_delivered: not the buyer');
select tests.expect(tests.fx('F2'), tests.deliver('SH1', true), 'err:42501', 'mark_delivered: not another seller');
select tests.expect(tests.fx('F'), tests.deliver('R2', true), 'err:23514', 'mark_delivered: only a dispatched order');
select tests.expect(tests.fx('F'), tests.set_status('SH1', 'delivered'), 'err:23514', 'delivered is not a plain update');
select tests.expect(tests.fx('F'), tests.deliver('SH1', true), 'rows:1', 'mark_delivered: with the cash');
select is(tests.status('SH1'), 'delivered', 'mark_delivered: the order is delivered');
select is((select method || ' ' || status from public.payments where order_id = tests.fx('SH1')), 'cod successful',
  'mark_delivered: the cash is recorded, although the buyer never chose a method');

select tests.expect(tests.fx('F'), tests.receive('SH1'), 'err:42501', 'confirm_receipt: not the seller');
select tests.expect(tests.fx('B2'), tests.receive('SH1'), 'err:42501', 'confirm_receipt: not a stranger');
select tests.expect(tests.fx('B'), tests.receive('SH1'), 'rows:1', 'confirm_receipt: a paid order');
select is(tests.status('SH1'), 'completed', 'confirm_receipt: completes it');

-- buyer first, cash later
select tests.expect(tests.fx('B'), tests.receive('SH2'), 'rows:1', 'confirm_receipt: an unpaid order');
select is(tests.status('SH2'), 'delivered', 'an unpaid order cannot complete');
select tests.expect(tests.fx('B'), tests.receive('SH2'), 'err:23514', 'confirm_receipt: once');
select tests.expect(tests.fx('F'),
  format('update public.payments set status = %L where order_id = %L', 'successful', tests.fx('SH2')), 'n:1',
  'the seller records the cash');
select is(tests.status('SH2'), 'completed', 'and the confirmed order completes');

-- cash later, buyer never says
select tests.expect(tests.fx('F'), tests.deliver('SH3', false), 'rows:1', 'mark_delivered: cash not yet received');
select is((select status::text from public.payments where order_id = tests.fx('SH3')), 'pending', 'the payment waits');

-- an old bank transfer is not turned into cash ------------------------------
create function tests.payments_of(k text) returns text language sql as $$
  select string_agg(method || ' ' || status, ', ' order by method) from public.payments where order_id = tests.fx(k);
$$;
select tests.new_order(k, 'dispatched') from (values ('BT1'), ('BT2'), ('BT3')) v(k);
insert into public.payments (order_id, buyer_id, amount, method, provider)
  select tests.fx(k), tests.fx('B'), 100, 'bank_transfer', 'manual' from (values ('BT1'), ('BT2'), ('BT3')) v(k);

select tests.expect(tests.fx('F'), tests.deliver('BT1', false), 'rows:1', 'bank transfer: delivered, not paid yet');
select is(tests.payments_of('BT1'), 'bank_transfer pending', 'bank transfer: still awaited after delivery');
select tests.expect(tests.fx('F'),
  format('update public.payments set status = %L where order_id = %L', 'successful', tests.fx('BT1')), 'n:1',
  'bank transfer: the seller records it');
select is(tests.payments_of('BT1'), 'bank_transfer successful', 'bank transfer: recorded as a bank transfer');

select tests.expect(tests.fx('B'), tests.receive('BT2'), 'rows:1', 'bank transfer: the buyer confirms first');
select is(tests.payments_of('BT2'), 'bank_transfer pending', 'bank transfer: still awaited after receipt');

select tests.expect(tests.fx('F'), tests.deliver('BT3', true), 'rows:1', 'bank transfer: the seller took cash instead');
select is(tests.payments_of('BT3'), 'bank_transfer cancelled, cod successful', 'bank transfer: the cash is what is recorded');

-- disputes -----------------------------------------------------------------
select tests.expect(tests.fx('B'), tests.set_status('SH4', 'disputed'), 'err:23514', 'dispute: needs a reason');
select tests.expect(tests.fx('F'), tests.set_status('SH4', 'disputed', 'x'), 'err:42501', 'dispute: not the seller');
select tests.expect(tests.fx('B'), tests.set_status('OLD_D', 'disputed', 'Never came'), 'err:23514',
  'dispute: "not received" is open for 7 days from dispatch');
select tests.expect(tests.fx('B'), tests.set_status('SH4', 'disputed', 'Never came'), 'n:1', 'dispute: not received');
select is((select dispute_until(o) from public.orders o where id = tests.fx('SH4')), null, 'dispute: no second window');
select tests.expect(tests.fx('A'), format('update public.orders set status = %L, admin_action_reason = %L where id = %L',
  'completed', 'Courier receipt shown', tests.fx('SH4')), 'n:1', 'dispute: the admin settles it', 'aal2');
select tests.expect(tests.fx('B'), tests.set_status('SH4', 'disputed', 'Again'), 'err:23514', 'dispute: one per order');
select tests.expect(tests.fx('B'), tests.set_status('SH3', 'disputed', 'Damaged'), 'n:1', 'dispute: from delivered');

-- deadlines ----------------------------------------------------------------
insert into public.payments (order_id, buyer_id, amount, method, provider)
  values (tests.fx('OLD_DEL'), tests.fx('B'), 100, 'cod', 'manual');
update public.payments set status = 'successful' where order_id = tests.fx('OLD_DEL');
select tests.expect(tests.fx('B'), 'select public.run_order_deadlines()', 'err:42501', 'deadlines: no user runs the job');
select public.run_order_deadlines();
select is(tests.status('OLD_P'), 'expired', 'deadlines: an unanswered order expires with nobody reading it');
select is(tests.status('OLD_DEL'), 'completed', 'deadlines: a paid, delivered order completes after 3 days');
select is(tests.status('OLD_DEL_UNPAID'), 'delivered', 'deadlines: an unpaid one does not');
select is(tests.status('P'), 'pending', 'deadlines: a fresh order is left alone');
select is((select count(*)::int from cron.job where jobname = 'order-deadlines'), 1, 'deadlines: the job is scheduled');

-- reservation (D26): L1 has 10 ------------------------------------------------
update public.orders set status = 'cancelled' where id = tests.fx('C');
select tests.new_order('A1', 'pending');
select tests.new_order('A2', 'pending');
update public.order_items set quantity = 6 where order_id in (tests.fx('A1'), tests.fx('A2'));
-- R2 still holds 1, so 9 are free
select tests.expect(tests.fx('F'), tests.set_status('A1', 'confirmed'), 'n:1', 'reserve: the first 6 are accepted');
select is((select available from public.available_stock(array[tests.fx('L1')])), 3::numeric,
  'reserve: accepted orders are no longer offered');
select tests.expect(tests.fx('F'), tests.set_status('A2', 'confirmed'), 'err:P0001', 'reserve: the same stock is not promised twice');
select tests.expect(tests.fx('F'), tests.set_status('A1', 'cancelled', 'Changed'), 'n:1', 'reserve: cancelling releases it');
select tests.expect(tests.fx('F'), tests.set_status('A2', 'confirmed'), 'n:1', 'reserve: so the second can be accepted');
update public.listings set quantity = 7 where id = tests.fx('L1');
select is((select availability from public.listing_availability(array[tests.fx('L1')])), 'out_of_stock',
  'reserve: a fully promised listing reads as out of stock');

-- a deleted account's token ------------------------------------------------
update auth.users set deleted_at = now() where id = tests.fx('B2');
select tests.expect(tests.fx('B2'), format(
  'insert into public.orders (fulfilment, contact_phone, buyer_id, seller_id) values (''pickup'', ''+923001234567'', %L, %L)',
  tests.fx('B2'), tests.fx('F')), 'err:42501', 'a deleted account cannot place an order with a token still alive');

select * from finish();
rollback;
