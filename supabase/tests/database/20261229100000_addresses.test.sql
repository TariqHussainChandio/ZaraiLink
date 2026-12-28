-- U4: saved addresses are their owner's alone (20261229100000).
begin;
select plan(5);

insert into auth.users (id, email) values
  ('a4000000-0000-0000-0000-000000000001', 'u4-one@test.local'),
  ('a4000000-0000-0000-0000-000000000002', 'u4-two@test.local');
update public.profiles set role = 'buyer' where id::text like 'a4000000-%';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a4000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.addresses (user_id, label, address, city, phone, is_default)
     values ('a4000000-0000-0000-0000-000000000001', 'Home', 'Street 1', 'Multan', '+923001234567', true) $$,
  'a buyer keeps an address');
select lives_ok(
  $$ insert into public.addresses (user_id, label, address, city, phone, is_default)
     values ('a4000000-0000-0000-0000-000000000001', 'Farm', 'Chak 5', 'Multan', '+923001234567', true) $$,
  'and a second one as the default');
select results_eq(
  $$ select label from public.addresses where is_default $$, array['Farm'], 'only the newest default stays');

select set_config('request.jwt.claims', '{"sub":"a4000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is_empty($$ select 1 from public.addresses $$, 'another buyer sees none of them');
select throws_ok(
  $$ insert into public.addresses (user_id, label, address, city, phone)
     values ('a4000000-0000-0000-0000-000000000001', 'Mine', 'X', 'Y', '+923001234567') $$,
  '42501', null, 'and cannot add one in their name');
reset role;

select * from finish();
rollback;
