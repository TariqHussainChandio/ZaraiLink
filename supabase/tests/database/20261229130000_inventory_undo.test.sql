-- Pair for migration 20261229130000_inventory_undo.sql (D30): undo writes the opposite ledger row under the same source,
-- once, for the dealer's own recent hand entries and transfers only; it never edits history and never takes stock
-- below zero.
begin;
\ir ../helpers/rls_helpers.inc
select plan(17);

do $$
declare
  a uuid := tests.make_user('UA', 'dealer');
  b uuid := tests.make_user('UB', 'dealer');
  adm uuid := tests.make_user('UADM', 'buyer');
  la1 uuid; la2 uuid; pa uuid;
begin
  alter table public.profiles disable trigger guard_profiles_role;
  update public.profiles set role = 'buyer' where role = 'admin';
  update public.profiles set role = 'admin' where id = adm;
  alter table public.profiles enable trigger guard_profiles_role;
  perform tests.approve(array[a, b]);
  insert into public.inventory_locations (dealer_id, name, kind, is_default) values (a, 'A shop', 'shop', true) returning id into la1;
  insert into public.inventory_locations (dealer_id, name, kind) values (a, 'A godown', 'godown') returning id into la2;
  insert into public.inventory_products (dealer_id, sku, name) values (a, 'UREA-U', 'Urea') returning id into pa;
  insert into tests.fixtures values ('LA1', la1), ('LA2', la2), ('PA', pa);
end $$;

create function tests.undo(_uid uuid, _movement text) returns text language sql as $$
  select tests.probe(_uid, format('select public.undo_movement(%s)', tests.l(_movement)))
$$;
create function tests.stock(_location text) returns numeric language sql as $$
  select coalesce((select quantity from public.inventory_stock
                    where product_id = tests.fx('PA') and location_id = tests.fx(_location)), 0)
$$;
-- The newest movement of the product with this source and direction, remembered under a name.
create function tests.remember(_name text, _source text, _direction text, _location text) returns void language sql as $$
  insert into tests.fixtures
  select _name, id from public.inventory_movements
   where product_id = tests.fx('PA') and source = _source::public.inventory_movement_source
     and direction = _direction::public.inventory_movement_direction and location_id = tests.fx(_location)
     and reversal_of is null
   order by quantity_after limit 1
$$;

select tests.probe(tests.fx('UA'), format('select public.record_movement(%s, %s, ''in'', ''RESTOCK'', 10)', tests.l('PA'), tests.l('LA1')));
select tests.probe(tests.fx('UA'), format('select public.record_movement(%s, %s, ''out'', ''LOCAL_SALE'', 4)', tests.l('PA'), tests.l('LA1')));
select tests.remember('SALE', 'LOCAL_SALE', 'out', 'LA1');
select tests.remember('IN', 'RESTOCK', 'in', 'LA1');

select is(tests.undo(tests.fx('UB'), 'SALE'), 'err:P0002', 'another dealer cannot undo it');
select is(tests.undo(tests.fx('UADM'), 'SALE'), 'err:42501', 'the admin cannot undo it');
select is(tests.stock('LA1'), 6::numeric, 'refused undos move nothing');

select is(tests.undo(tests.fx('UA'), 'SALE'), 'rows:1', 'the dealer undoes their sale');
select is(tests.stock('LA1'), 10::numeric, 'the stock is back');
select is((select source::text || ' ' || direction::text || ' ' || reason from public.inventory_movements
            where reversal_of = tests.fx('SALE')), 'LOCAL_SALE in Undo', 'the reversal is a new row under the same source');
select is((select quantity from public.inventory_movements where id = tests.fx('SALE')), 4::numeric, 'the sale itself is untouched');
select is(tests.undo(tests.fx('UA'), 'SALE'), 'err:22023', 'an entry is undone once');
insert into tests.fixtures select 'REV', id from public.inventory_movements where reversal_of = tests.fx('SALE');
select is(tests.undo(tests.fx('UA'), 'REV'), 'err:22023', 'an undo cannot be undone');

-- A transfer goes back as a whole.
select tests.probe(tests.fx('UA'), format('select public.transfer_stock(%s, %s, %s, 7)', tests.l('PA'), tests.l('LA1'), tests.l('LA2')));
select tests.remember('TOUT', 'TRANSFER', 'out', 'LA1');
select tests.remember('TIN', 'TRANSFER', 'in', 'LA2');
select is(tests.undo(tests.fx('UA'), 'TOUT'), 'rows:1', 'a transfer is undone from either half');
select is(array[tests.stock('LA1'), tests.stock('LA2')], array[10, 0]::numeric[], 'both locations are back');
select is(tests.undo(tests.fx('UA'), 'TIN'), 'err:22023', 'the other half is already undone');

-- Undoing the stock that came in is refused once it has been sold.
select tests.probe(tests.fx('UA'), format('select public.record_movement(%s, %s, ''out'', ''LOCAL_SALE'', 8)', tests.l('PA'), tests.l('LA1')));
select isnt(tests.undo(tests.fx('UA'), 'IN'), 'rows:1', 'an undo never takes stock below zero');
select is(tests.stock('LA1'), 2::numeric, 'and moves nothing');

-- Old entries and purchases are refused.
update public.inventory_movements set created_at = now() - interval '25 hours' where id = tests.fx('IN');
select is(tests.undo(tests.fx('UA'), 'IN'), 'err:22023', 'an entry older than 24 hours is refused');

select is((select balanced from public.inventory_reconciliation() where product_id = tests.fx('PA')), true,
          'the ledger still reconciles');
select is(has_function_privilege('anon', 'public.undo_movement(uuid)', 'execute'), false, 'anon cannot call it');

select * from finish();
rollback;
