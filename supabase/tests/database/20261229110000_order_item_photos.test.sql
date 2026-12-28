-- U5: an order line takes its picture from the listing, whatever the client sends.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select has_column('public', 'order_items', 'image_url', 'order lines keep a picture');
select ok(
  pg_get_functiondef('public.snapshot_order_item()'::regprocedure) like '%l.images[1]%',
  'the picture is copied from the listing'
);
select function_privs_are(
  'public', 'snapshot_order_item', array[]::text[], 'authenticated', array[]::text[],
  'no client can call the snapshot function'
);

select * from finish();
rollback;
