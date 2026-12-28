-- Simulated payment gateway: who may settle a sandbox payment, "seller accepts first", and the refund record when an order
-- ends unfulfilled. Users: B/B2 buyers, F the seller of the fixture orders. BR-09/11/14.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- Four orders, each with a sandbox payment opened by the buyer (the API does the same through guard_payments_insert).
do $$
declare
  k text;
  ord uuid;
  pay uuid;
begin
  for k in select unnest(array['SO1', 'SO2', 'SO3', 'SO4']) loop
    insert into public.orders (buyer_id, seller_id, product_subtotal, delivery_charge)
      values (tests.fx('B'), tests.fx('F'), 100, 20) returning id into ord;
    insert into tests.fixtures values (k, ord);
    insert into public.payments (order_id, buyer_id, amount, method, provider)
      values (ord, tests.fx('B'), 120, 'jazzcash', 'sandbox') returning id into pay;
    insert into tests.fixtures values ('P' || k, pay);
  end loop;
end $$;

-- who may call the gateway functions ------------------------------------------------------------------------------
select tests.expect(tests.fx('B'), 'select public.start_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'jazzcash', '0000', 'success')$$, 'err:42501', 'sandbox: the buyer cannot start a gateway payment by calling the function directly');
select tests.expect(tests.fx('B'), 'select public.settle_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'successful', 'TXN1', null)$$, 'err:42501', 'sandbox: nor mark their own payment paid');
select tests.expect(tests.fx('F'), 'select public.settle_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'successful', 'TXN1', null)$$, 'err:42501', 'sandbox: nor can the seller call it');
select tests.expect(null, 'select public.settle_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'successful', 'TXN1', null)$$, 'err:42501', 'sandbox: nor anonymous');

-- the gateway functions' own rules (the backend calls them as service_role; the test runs as the owner) -------------
select extensions.throws_ok('select public.settle_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'successful', 'TXN1', null)$$, '23514', null, 'sandbox: a payment that was never started cannot be settled');
select extensions.throws_ok('select public.start_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B2') || $$, 'jazzcash', '0000', 'success')$$, '42501', null, 'sandbox: a stranger cannot start it');
select extensions.throws_ok('select public.start_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'jazzcash', '0000', 'nonsense')$$, '22023', null, 'sandbox: an unknown scenario is refused');
select extensions.throws_ok('select public.start_sandbox_payment(' || tests.l('PAY1') || ',' || tests.l('B') || $$, 'jazzcash', '0000', 'success')$$, '23514', null, 'sandbox: a cash on delivery payment cannot go through the gateway');

select public.start_sandbox_payment(tests.fx('PSO1'), tests.fx('B'), 'jazzcash', '0000', 'success');
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO1') || $$ and status = 'processing'$$, 'rows:1', 'sandbox: starting moves the payment to processing');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO1') || $$ and event_type = 'sandbox_authorised' and payload ? 'last4' and not payload ? 'card' and not payload ? 'otp'$$, 'rows:1', 'sandbox: the event keeps the channel and last four digits only (BR-14)');

-- a seller does not decide it --------------------------------------------------------------------------------------
select tests.expect(tests.fx('F'), $$update public.payments set status = 'successful' where id = $$ || tests.l('PSO1'), 'err:42501', 'sandbox: the seller cannot mark a gateway payment received');
select tests.expect(tests.fx('F'), $$update public.payments set status = 'failed' where id = $$ || tests.l('PSO1'), 'err:42501', 'sandbox: nor failed');
-- seller accepts first -----------------------------------------------------------------------------------------------
select tests.expect(tests.fx('F'), $$update public.orders set status = 'confirmed' where id = $$ || tests.l('SO1'), 'err:23514', 'sandbox: the seller cannot accept an order whose payment is not complete');

select public.settle_sandbox_payment(tests.fx('PSO1'), tests.fx('B'), 'successful', 'TXN000000000001', null);
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO1') || $$ and status = 'successful' and provider_transaction_ref = 'TXN000000000001'$$, 'rows:1', 'sandbox: settling records success and the reference');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO1') || $$ and event_type = 'sandbox_captured'$$, 'rows:1', 'sandbox: and its own event');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO1') || $$ and event_type = 'manual_confirmation'$$, 'rows:0', 'sandbox: no manual-confirmation event for a gateway payment');
select extensions.throws_ok('select public.settle_sandbox_payment(' || tests.l('PSO1') || ',' || tests.l('B') || $$, 'failed', null, 'late')$$, '23514', null, 'sandbox: a settled payment cannot be settled again');
select tests.expect(tests.fx('F'), $$update public.orders set status = 'confirmed' where id = $$ || tests.l('SO1'), 'n:1', 'sandbox: once paid, the seller accepts the order');

-- refund record: the buyer cancels a paid, confirmed order -----------------------------------------------------------
select tests.expect(tests.fx('B'), $$update public.orders set status = 'cancelled', status_reason = 'Changed my mind' where id = $$ || tests.l('SO1'), 'n:1', 'sandbox: the buyer cancels the confirmed order');
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO1') || $$ and status = 'refunded'$$, 'rows:1', 'sandbox: its payment is recorded as refunded (an outcome only, BR-11)');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO1') || $$ and event_type = 'sandbox_refunded'$$, 'rows:1', 'sandbox: with a refund event');

-- decline, then retry ----------------------------------------------------------------------------------------------
select public.start_sandbox_payment(tests.fx('PSO2'), tests.fx('B'), 'card', '4242', 'declined');
select public.settle_sandbox_payment(tests.fx('PSO2'), tests.fx('B'), 'failed', null, 'declined');
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO2') || $$ and status = 'failed' and provider_transaction_ref is null$$, 'rows:1', 'sandbox: a decline leaves the payment failed and no reference');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO2') || $$ and event_type = 'sandbox_declined' and payload->>'reason' = 'declined'$$, 'rows:1', 'sandbox: with the reason on its event');
select tests.expect(tests.fx('B'), 'select id from public.orders where id = ' || tests.l('SO2') || $$ and status = 'pending'$$, 'rows:1', 'sandbox: the order stays pending after a decline');
select tests.expect(tests.fx('B'), 'insert into public.payments (order_id, buyer_id, amount, method, provider) values (' || tests.l('SO2') || ',' || tests.l('B') || $$, 1, 'easypaisa', 'sandbox')$$, 'n:1', 'sandbox: the buyer opens a new payment after a decline');
select tests.expect(tests.fx('F'), $$update public.orders set status = 'confirmed' where id = $$ || tests.l('SO2'), 'err:23514', 'sandbox: the retry has not been paid, so the order cannot be accepted');

-- timeout stays processing -------------------------------------------------------------------------------------------
select public.start_sandbox_payment(tests.fx('PSO3'), tests.fx('B'), 'jazzcash', '0002', 'timeout');
select public.settle_sandbox_payment(tests.fx('PSO3'), tests.fx('B'), 'processing', null, null);
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO3') || $$ and status = 'processing'$$, 'rows:1', 'sandbox: a gateway that has not answered leaves the payment processing');
select tests.expect(tests.fx('B'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PSO3') || $$ and event_type = 'sandbox_pending'$$, 'rows:1', 'sandbox: and says so');

-- an open payment on a rejected order is cancelled ---------------------------------------------------------------
select tests.expect(tests.fx('F'), $$update public.orders set status = 'rejected', status_reason = 'Out of season' where id = $$ || tests.l('SO3'), 'n:1', 'sandbox: the seller rejects an order whose payment is still open');
select tests.expect(tests.fx('B'), 'select id from public.payments where id = ' || tests.l('PSO3') || $$ and status = 'cancelled'$$, 'rows:1', 'sandbox: its open payment is cancelled');

-- cash on delivery is untouched ------------------------------------------------------------------------------------
update public.orders set status = 'delivered' where id = tests.fx('O1'); -- cash is recorded from delivery on
select tests.expect(tests.fx('F'), $$update public.payments set status = 'successful' where id = $$ || tests.l('PAY1'), 'n:1', 'cod: the seller still decides a cash on delivery payment');
select tests.expect(tests.fx('F'), 'select id from public.payment_transactions where payment_id = ' || tests.l('PAY1') || $$ and event_type = 'manual_confirmation'$$, 'rows:1', 'cod: with its own event');

select * from finish();
rollback;
