-- Pair for migration 20261129100000_currency_name_ur.sql (D21 follow-up).
-- Proves: currencies carry a nullable Urdu name (null falls back to English) and PKR has one; a blank or runaway name is
-- refused; only the admin writes it, and that write is audited with the admin as actor (BR-15); a farmer and anon are
-- refused. Users (helpers/rls_helpers.inc): A admin, F farmer, anon (null).
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- ---- the column ----------------------------------------------------------------------------------------------------
select has_column('public', 'currencies', 'name_ur', 'currencies.name_ur: exists');
select col_type_is('public', 'currencies', 'name_ur', 'text', 'currencies.name_ur: is text');
select col_is_null('public', 'currencies', 'name_ur', 'currencies.name_ur: is nullable (null shows the English name)');
select is((select name_ur from public.currencies where code = 'PKR'), 'پاکستانی روپیہ',
  'currencies: PKR has its Urdu name');
-- A migration's write has no session user (actor_id null); an admin's rows from smoke runs always carry one.
select is((select count(*)::int from public.audit_logs where target_entity = 'currencies' and actor_id is null), 0,
  'audit_logs: filling in the Urdu name is setup, not an audited admin action');

-- ---- the check (as the owner: the constraint, not a policy, is under test) -----------------------------------------
select throws_ok($$update public.currencies set name_ur = '   ' where code = 'PKR'$$,
  '23514', null, 'currencies.name_ur: a blank name is refused (null is the fallback, not an empty label)');
select throws_ok($$update public.currencies set name_ur = '' where code = 'PKR'$$,
  '23514', null, 'currencies.name_ur: an empty name is refused');
select throws_ok($$update public.currencies set name_ur = repeat('ر', 121) where code = 'PKR'$$,
  '23514', null, 'currencies.name_ur: 121 characters are refused');
select lives_ok($$update public.currencies set name_ur = repeat('ر', 120) where code = 'PKR'$$,
  'currencies.name_ur: 120 characters are accepted');
select lives_ok($$update public.currencies set name_ur = null where code = 'PKR'$$,
  'currencies.name_ur: null (untranslated) is accepted');
update public.currencies set name_ur = 'پاکستانی روپیہ' where code = 'PKR';

-- ---- who writes it ---------------------------------------------------------------------------------------------------
select tests.expect(tests.fx('F'), $$update public.currencies set name_ur = 'کسان کا روپیہ' where code = 'PKR'$$,
  'n:0', 'currencies.name_ur: a farmer updates nothing');
select tests.expect(null, $$update public.currencies set name_ur = 'گمنام روپیہ' where code = 'PKR'$$,
  'err:42501', 'currencies.name_ur: anon is refused (no update grant)');
select is((select name_ur from public.currencies where code = 'PKR'), 'پاکستانی روپیہ',
  'currencies.name_ur: unchanged after the refused writes');
-- created_at >= now(): this transaction's rows only (now() is fixed for it, and the audit guard stamps every row with it).
select is((select count(*)::int from public.audit_logs where target_entity = 'currencies' and created_at >= now()), 0,
  'audit_logs: a refused write writes no row');

select tests.expect(tests.fx('A'), $$update public.currencies set name_ur = 'روپیہ' where code = 'PKR'$$,
  'n:1', 'currencies.name_ur: the admin updates it', 'aal2');
select is((select name_ur from public.currencies where code = 'PKR'), 'روپیہ', 'currencies.name_ur: and it is stored');
select is(
  (select concat_ws(' | ', action, metadata ->> 'change', (actor_id = tests.fx('A'))::text,
                    (target_id = (select id from public.currencies where code = 'PKR'))::text,
                    previous_state::text, new_state::text)
     from public.audit_logs where target_entity = 'currencies' and created_at >= now()),
  'reference_data_changed | update | true | true | {"name_ur": "پاکستانی روپیہ"} | {"name_ur": "روپیہ"}',
  'audit_logs: one reference_data_changed row, the admin as actor, recording only name_ur (BR-15)');

select * from finish();
rollback;
