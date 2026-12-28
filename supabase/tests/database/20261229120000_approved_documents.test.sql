-- Pair for migration 20261229120000_approved_documents.sql. An approved dealer or expert adds newer documents and
-- removes none; a suspended one adds nothing; no one else adds in their name or reads them.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();

select tests.world();
select tests.approval_world();
-- Storage refuses direct deletes unless its API sets this flag; the policies are what is under test here.
select set_config('storage.allow_delete_query', 'true', true);

select is(
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'can_add_application_document'
      and p.prosecdef and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')),
  1::bigint, 'can_add_application_document: a definer function with a pinned search_path');
select tests.expect(null, 'select 1 where public.can_add_application_document()', 'err:42501', 'anon cannot call it');
select tests.expect(tests.fx('PD'), 'select 1 where public.can_add_application_document()', 'rows:0', 'not while under review');
select tests.expect(tests.fx('B'), 'select 1 where public.can_add_application_document()', 'rows:0', 'a buyer has no application');

-- An approved account adds newer documents and keeps what was approved (20261229120000) -------------------------------
select tests.expect(tests.fx('D'), $$insert into storage.objects (bucket_id, name, owner, metadata) values ('dealer-documents', $$
  || quote_literal(tests.fx('D') || '/renewed.pdf') || ', ' || tests.l('D') || $$, '{"mimetype": "application/pdf", "size": 512}')$$, 'n:1', 'approved: a dealer uploads a newer file');
select tests.expect(tests.fx('D'), 'insert into public.dealer_documents (dealer_id, storage_path, file_name, created_at) values (' || tests.l('D') || ', ' || quote_literal(tests.fx('D') || '/renewed.pdf') || $$, 'renewed.pdf', '2001-01-01')$$, 'n:1', 'approved: and registers it');
select ok((select created_at > now() - interval '1 minute' from public.dealer_documents where storage_path = tests.fx('D') || '/renewed.pdf'), 'approved: dated by the server, not the client');
select is((select account_status::text from public.profiles where id = tests.fx('D')), 'approved', 'approved: adding a document does not reopen the application');
select tests.expect(tests.fx('D'), 'delete from public.dealer_documents where dealer_id = ' || tests.l('D'), 'n:0', 'approved: removes no document');
select tests.expect(tests.fx('D'), $$delete from storage.objects where bucket_id = 'dealer-documents' and owner = $$ || tests.l('D'), 'n:0', 'approved: nor its file');
select tests.expect(tests.fx('D2'), 'select id from public.dealer_documents where dealer_id = ' || tests.l('D'), 'rows:0', 'approved: another dealer cannot read it');
select tests.expect(tests.fx('D2'), 'insert into public.dealer_documents (dealer_id, storage_path, file_name) values (' || tests.l('D') || ', ' || quote_literal(tests.fx('D') || '/renewed.pdf') || $$, 'x.pdf')$$, 'err:42501', 'approved: nobody adds in their name');
select tests.expect(tests.fx('A'), 'select id from public.dealer_documents where dealer_id = ' || tests.l('D'), 'rows:' || (select count(*) from public.dealer_documents where dealer_id = tests.fx('D')), 'approved: an admin sees the new document');
insert into storage.objects (bucket_id, name, owner) values ('expert-documents', tests.fx('E') || '/cv.pdf', tests.fx('E'));
select tests.expect(tests.fx('E'), 'insert into public.expert_documents (expert_id, storage_path, file_name) values (' || tests.l('E') || ', ' || quote_literal(tests.fx('E') || '/cv.pdf') || $$, 'cv.pdf')$$, 'n:1', 'approved: an expert adds a newer document too');
select tests.expect(tests.fx('E'), 'delete from public.expert_documents where expert_id = ' || tests.l('E'), 'n:0', 'approved: and removes none');
update public.profiles set is_suspended = true where id = tests.fx('D');
select tests.expect(tests.fx('D'), $$insert into storage.objects (bucket_id, name, owner) values ('dealer-documents', $$ || quote_literal(tests.fx('D') || '/blocked.pdf') || ', ' || tests.l('D') || ')', 'err:42501', 'suspended: an approved dealer uploads nothing');
select tests.expect(tests.fx('D'), 'select 1 where public.can_add_application_document()', 'rows:0', 'suspended: and may not add a document');
update public.profiles set is_suspended = false where id = tests.fx('D');

select * from finish();
rollback;
