-- U3: banners, category pictures' bucket and the popular ranking (20261229090000).
begin;
select plan(11);

insert into auth.users (id, email) values
  ('a3000000-0000-0000-0000-000000000001', 'u3-admin@test.local'),
  ('a3000000-0000-0000-0000-000000000002', 'u3-seller@test.local');
-- Roles are set as the owner with the guard paused; one admin ever (20261120080000), so any local one steps aside.
alter table public.profiles disable trigger guard_profiles_role;
update public.profiles set role = 'buyer' where role = 'admin';
update public.profiles set role = 'admin' where id = 'a3000000-0000-0000-0000-000000000001';
update public.profiles set role = 'farmer' where id = 'a3000000-0000-0000-0000-000000000002';
alter table public.profiles enable trigger guard_profiles_role;

insert into public.banners (id, title, image_url, is_active) values
  ('a3000000-0000-0000-0000-00000000000b', 'On', 'http://x/on.jpg', true),
  ('a3000000-0000-0000-0000-00000000000c', 'Off', 'http://x/off.jpg', false);

insert into public.listings (id, owner_id, title, price, unit, quantity, status, seller_role) values
  ('a3000000-0000-0000-0000-0000000000a1', 'a3000000-0000-0000-0000-000000000002', 'Seen once', 10, 'kg', 5, 'active', 'farmer'),
  ('a3000000-0000-0000-0000-0000000000a2', 'a3000000-0000-0000-0000-000000000002', 'Seen twice', 10, 'kg', 5, 'active', 'farmer');
-- Views already on this database would outrank the fixtures; rolled back with the test.
delete from public.listing_views;
insert into public.listing_views (listing_id) values
  ('a3000000-0000-0000-0000-0000000000a1'),
  ('a3000000-0000-0000-0000-0000000000a2'),
  ('a3000000-0000-0000-0000-0000000000a2');

set local role anon;
select results_eq(
  $$ select title from public.banners order by title $$, array['On'],
  'a visitor sees only the banners that are on');
select throws_ok(
  $$ insert into public.banners (title, image_url) values ('No', 'http://x/n.jpg') $$, '42501', null,
  'a visitor cannot add a banner');
select results_eq(
  $$ select public.popular_listing_ids(2)::text $$,
  array['a3000000-0000-0000-0000-0000000000a2', 'a3000000-0000-0000-0000-0000000000a1'],
  'the popular ranking is by views, and a visitor may read it');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a3000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select count(*)::int from public.banners $$, array[1], 'a seller sees only the banners that are on');
select throws_ok(
  $$ insert into public.banners (title, image_url) values ('No', 'http://x/n.jpg') $$, '42501', null,
  'a seller cannot add a banner, whatever the sign-in level');

select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('catalog-images', 'u3/no.jpg') $$, '42501', null,
  'a seller cannot upload a catalog picture');

select set_config('request.jwt.claims', '{"sub":"a3000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select results_eq($$ select count(*)::int from public.banners $$, array[2], 'an admin sees the ones that are off too');
-- No second factor for the one admin (D19, 20261120080000).
select lives_ok(
  $$ insert into public.banners (title, image_url) values ('Rabi seed', 'http://x/r.jpg') $$,
  'the admin adds a banner');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('catalog-images', 'u3/yes.jpg') $$,
  'and uploads a catalog picture');
select results_eq(
  $$ select count(*)::int from storage.objects where bucket_id = 'catalog-images' and name = 'u3/yes.jpg' $$,
  array[1], 'which the admin can read back to replace or remove it');
select results_eq(
  $$ select count(*)::int from public.audit_logs where target_entity = 'banners' and new_state ->> 'title' = 'Rabi seed' $$,
  array[1], 'and the database wrote the audit row (BR-15)');
reset role;

select * from finish();
rollback;
