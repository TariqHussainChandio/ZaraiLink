-- U2 (20261229080000_market_product.sql): ratings no seller can write, review photos only from the author's folder,
-- and a wishlist that is its buyer's alone.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- ── ratings ──
select tests.expect(tests.fx('F'), 'update public.listings set rating_avg = 5, rating_count = 99 where id = ' || tests.l('L1'),
  'n:1', 'an owner''s edit goes through');
select is((select rating_count from public.listings where id = tests.fx('L1')), 0, 'but writes no stars');
update public.reviews set listing_id = tests.fx('L1') where id = tests.fx('REV1');
select results_eq('select rating_avg, rating_count from public.listings where id = ' || tests.l('L1'),
  $$values (5.00::numeric(3,2), 1)$$, 'a review counts on its listing');
select tests.expect(tests.fx('A'), $$update public.reviews set hidden_at = now(), hidden_reason = 'Abusive' where id = $$ || tests.l('REV1'),
  'n:1', 'an admin hides it', 'aal2');
select is((select rating_count from public.listings where id = tests.fx('L1')), 0, 'and it stops counting');
select is((select rating_count from public.seller_summary(tests.fx('F'))), 0, 'on the seller too');
select tests.expect(null, 'select * from public.seller_summary(' || tests.l('F') || ')', 'rows:1', 'anyone reads a seller''s summary');
select tests.expect(null, 'select * from public.seller_summary(' || tests.l('B') || ')', 'rows:0', 'but not a buyer''s');

select tests.expect(tests.fx('F'), $$update public.listings set specifications = '[{"label":"Weight","value":"40 kg"}]' where id = $$ || tests.l('L1'),
  'n:1', 'an owner adds a specification');
select tests.expect(tests.fx('F'), $$update public.listings set specifications = '[{"label":""}]' where id = $$ || tests.l('L1'),
  'err:23514', 'a malformed one is refused');
select tests.expect(tests.fx('F'), 'update public.listings set delivery_days = 90 where id = ' || tests.l('L1'),
  'err:23514', 'delivery days stay within a month');

-- ── review photos ──
select ok(has_column_privilege('authenticated', 'public.reviews', 'photos', 'insert'),
  'a buyer may send photos with a new review');
select ok(not has_column_privilege('authenticated', 'public.reviews', 'photos', 'update'),
  'and nobody changes them afterwards');
select throws_ok(format('update public.reviews set photos = array[%L] where id = %L', tests.fx('B2') || '/x.jpg', tests.fx('REV1')),
  '42501', null, 'a review carries no one else''s photo');
select tests.expect(tests.fx('B'), format('insert into storage.objects (bucket_id, name) values (''review-photos'', %L)', tests.fx('B') || '/a.jpg'),
  'n:1', 'a buyer uploads into their own folder');
select tests.expect(tests.fx('B2'), format('insert into storage.objects (bucket_id, name) values (''review-photos'', %L)', tests.fx('B') || '/b.jpg'),
  'err:42501', 'not into another''s');
update public.reviews set photos = array[tests.fx('B') || '/a.jpg'] where id = tests.fx('REV1');
select tests.expect(tests.fx('B'), $$select 1 from storage.objects where bucket_id = 'review-photos'$$, 'rows:1', 'the author reads their own');
select tests.expect(tests.fx('B2'), $$select 1 from storage.objects where bucket_id = 'review-photos'$$, 'rows:0', 'another buyer does not');
select tests.expect(tests.fx('A'), format($$select 1 from storage.objects where bucket_id = 'review-photos' and name like %L$$, tests.fx('B') || '/%'), 'rows:1', 'the admin does');

-- ── wishlist ──
create function tests.wish(who text, listing text) returns text language sql as $$
  select format('insert into public.wishlist_items (user_id, listing_id) values (%L, %L)', tests.fx(who), tests.fx(listing));
$$;
select tests.expect(tests.fx('B'), tests.wish('B', 'L1'), 'n:1', 'a buyer saves a listing');
select tests.expect(tests.fx('B'), tests.wish('B2', 'L1'), 'err:42501', 'not onto another''s list');
select tests.expect(tests.fx('B'), tests.wish('B', 'L2'), 'err:42501', 'nor a hidden listing');
select tests.expect(tests.fx('F2'), tests.wish('F2', 'L1'), 'err:42501', 'only a buyer keeps a wishlist (D20)');
select tests.expect(tests.fx('S'), tests.wish('S', 'L1'), 'err:42501', 'a suspended account saves nothing');
select tests.expect(null, 'select 1 from public.wishlist_items', 'err:42501', 'anon reads none');
select tests.expect(tests.fx('B2'), 'select 1 from public.wishlist_items', 'rows:0', 'another buyer reads nothing');
select tests.expect(tests.fx('F'), 'select 1 from public.wishlist_items', 'rows:0', 'nor does the seller');
select tests.expect(tests.fx('B2'), 'delete from public.wishlist_items', 'n:0', 'another buyer removes nothing');
select tests.expect(tests.fx('B'), 'delete from public.wishlist_items', 'n:1', 'the owner removes their own');

select * from finish();
rollback;
