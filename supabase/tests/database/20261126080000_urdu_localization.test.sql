-- Pair for migration 20261126080000_urdu_localization.sql (C1, D21).
-- Proves: every user picks their own interface language, and nobody sets another user's (the admin included); only
-- 'en' and 'ur' are accepted; the admin's fixed details stay fixed; the reference data and every disease class carry
-- Urdu names; the Urdu advice has its own review, reset by an Urdu edit and untouched by an English one (BR-13).
-- Users (helpers/rls_helpers.inc): A admin, B/B2 buyers, F farmer.
begin;
\ir ../helpers/rls_helpers.inc
select * from no_plan();
select tests.world();

-- ---- profiles.preferred_language ------------------------------------------------------------------------------------
select is((select preferred_language from public.profiles where id = tests.fx('F')), 'en',
  'preferred_language: a new profile starts in English');
select tests.expect(tests.fx('F'), $$update public.profiles set preferred_language = 'ur' where id = $$ || tests.l('F'),
  'n:1', 'preferred_language: a farmer switches their own to Urdu');
select is((select preferred_language from public.profiles where id = tests.fx('F')), 'ur',
  'preferred_language: and it is stored');
select tests.expect(tests.fx('F'), $$update public.profiles set preferred_language = 'fr' where id = $$ || tests.l('F'),
  'err:23514', 'preferred_language: a language the app does not have is refused');
select tests.expect(tests.fx('B'), $$update public.profiles set preferred_language = 'ur' where id = $$ || tests.l('B2'),
  'n:0', 'preferred_language: a buyer reaches no one else''s');
select tests.expect(tests.fx('A'), $$update public.profiles set preferred_language = 'ur' where id = $$ || tests.l('A'),
  'n:1', 'preferred_language: the admin switches their own');
select tests.expect(tests.fx('A'), $$update public.profiles set preferred_language = 'ur' where id = $$ || tests.l('B'),
  'err:42501', 'preferred_language: the admin does not set another user''s');
select is((select preferred_language from public.profiles where id = tests.fx('B')), 'en',
  'preferred_language: the other user''s language is unchanged');
select tests.expect(tests.fx('A'), $$update public.profiles set full_name = 'Someone else' where id = $$ || tests.l('A'),
  'err:42501', 'profiles: the admin''s name is still fixed');

-- ---- Urdu reference names --------------------------------------------------------------------------------------------
-- The seeded keys (seed.sql and the migrations), not every row: other test files add their own fixtures.
select is((select count(*)::int from public.categories where name_ur is not null and slug in
            ('vegetables', 'fruits', 'grains-cereals', 'dairy', 'livestock', 'seeds-saplings', 'fertilizers', 'farm-equipment')),
  8, 'categories: every seeded category has an Urdu name');
select is((select count(*)::int from public.crops where name_ur is not null and name in
            ('Wheat', 'Rice', 'Maize', 'Sugarcane', 'Cotton', 'Potato', 'Tomato', 'Onion', 'Chili', 'Mango', 'Citrus', 'Banana')),
  12, 'crops: every seeded crop has an Urdu name');
select is((select count(*)::int from public.units where label_ur is not null and code in
            ('kg', 'g', 'ton', 'liter', 'bag', 'dozen', 'piece', 'acre', 'kanal', 'marla')),
  10, 'units: every seeded unit has an Urdu label');
-- The seven documents the migrations seed (20261012080000), by key: an admin may add more on a local database (the
-- smoke runs' "Audit document" rows), and those carry whatever Urdu text the admin gave them.
create temp table seeded_documents (role public.application_role, code text) on commit drop;
insert into seeded_documents values
  ('dealer', 'business_registration'), ('dealer', 'business_licence'), ('dealer', 'other'),
  ('expert', 'degree'), ('expert', 'experience'), ('expert', 'institution'), ('expert', 'other');
select is((select count(*)::int from public.required_documents r join seeded_documents s using (role, code)
            where r.label_ur is null or r.description_ur is null), 0,
  'required_documents: every seeded document has an Urdu label and description');
select is((select count(*)::int from public.required_documents r join seeded_documents s using (role, code)), 7,
  'required_documents: all seven seeded documents were checked');
-- A migration's write has no session user, so had these triggers been left on it would have written rows with no actor.
-- An admin's rows (smoke runs, earlier tests on this database) always carry one, so they are left out.
select is((select count(*)::int from public.audit_logs
            where target_entity in ('required_documents', 'disease_knowledge') and actor_id is null), 0,
  'audit_logs: filling in the Urdu reference data is setup, not an audited admin action');
select is((select count(*)::int from public.disease_knowledge where crop_ur is null or disease_ur is null), 0,
  'disease_knowledge: every class has an Urdu crop and disease name');
select is((select count(*)::int from public.disease_knowledge), 38, 'disease_knowledge: all 38 classes were checked');
-- The Urdu advice itself is filled by C1b (20261126090000, tested in its own file); none of it starts out reviewed.
select is((select count(*)::int from public.disease_knowledge where review_status_ur <> 'pending_review'),
  0, 'disease_knowledge: no Urdu advice counts as reviewed');
select is((select disease_ur from public.disease_knowledge where class_label = 'Potato___healthy'), 'صحت مند',
  'disease_knowledge: a healthy class reads صحت مند');
select throws_ok($$update public.crops set name_ur = '  ' where name = 'Wheat'$$,
  '23514', null, 'crops: a blank Urdu name is refused (null is the fallback, not an empty label)');

-- ---- Urdu advice review (BR-13), as the admin, the only one who may edit disease_knowledge -------------------------
-- Since C1b every class has Urdu advice, so the statement clears it in the same breath to reach the constraint.
select tests.expect(tests.fx('A'), $$update public.disease_knowledge set advisory_ur = null, review_status_ur = 'reviewed' where class_label = 'Tomato___Late_blight'$$,
  'err:23514', 'review_status_ur: Urdu advice that does not exist cannot be reviewed');
select tests.expect(tests.fx('F'), $$update public.disease_knowledge set advisory_ur = 'x' where class_label = 'Tomato___Late_blight'$$,
  'n:0', 'disease_knowledge: a farmer edits no Urdu advice');
-- Both reviews signed off first, so each reset below is visible.
select tests.expect(tests.fx('A'), $$update public.disease_knowledge set review_status = 'reviewed',
    advisory_ur = 'پتوں کے نشانات پچھیتے جھلساؤ کی علامت ہو سکتے ہیں۔ تشخیص کے لیے زرعی ماہر سے رجوع کریں۔',
    review_status_ur = 'reviewed' where class_label = 'Tomato___Late_blight'$$,
  'n:1', 'review_status_ur: the admin writes and signs off the Urdu advice, and the English one');
select is((select review_status || '/' || review_status_ur from public.disease_knowledge where class_label = 'Tomato___Late_blight'),
  'reviewed/reviewed', 'review_status_ur: both reviews are recorded');
select tests.expect(tests.fx('A'), $$update public.disease_knowledge set advisory_ur = 'ترمیم شدہ مشورہ۔', review_status_ur = 'reviewed'
    where class_label = 'Tomato___Late_blight'$$,
  'n:1', 'review_status_ur: the admin edits the reviewed Urdu advice');
select is((select review_status || '/' || review_status_ur from public.disease_knowledge where class_label = 'Tomato___Late_blight'),
  'reviewed/pending_review',
  'review_status_ur: the edited Urdu advice is back to pending review, the English review untouched');
select tests.expect(tests.fx('A'), $$update public.disease_knowledge set review_status_ur = 'reviewed' where class_label = 'Tomato___Late_blight'$$,
  'n:1', 'review_status_ur: the admin signs the edited Urdu advice off again');
select tests.expect(tests.fx('A'), $$update public.disease_knowledge set advisory = 'Edited English advice.' where class_label = 'Tomato___Late_blight'$$,
  'n:1', 'review_status: the admin edits the reviewed English advice');
select is((select review_status || '/' || review_status_ur from public.disease_knowledge where class_label = 'Tomato___Late_blight'),
  'pending_review/reviewed',
  'review_status: the English edit resets only the English review, the Urdu review untouched');
-- created_at >= now(): this transaction's rows only (now() is fixed for it, and the audit guard stamps every row with it).
select is((select count(*)::int from public.audit_logs where action = 'ai_configuration_changed'
             and metadata ->> 'class_label' = 'Tomato___Late_blight' and created_at >= now()), 4,
  'audit_logs: the audit trigger is back on, and each of the admin''s four edits above is logged (BR-15)');
select is((select string_agg(tgname || '=' || tgenabled::text, ',' order by tgname) from pg_trigger
            where tgname in ('audit_required_documents', 'audit_disease_knowledge')),
  'audit_disease_knowledge=O,audit_required_documents=O', 'audit triggers: both are enabled after the migration');

select * from finish();
rollback;
