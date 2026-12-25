-- Pair for migration 20261126090000_urdu_disease_advice.sql (C1b, D21).
-- Proves: every one of the 38 disease classes carries Urdu advice whose lists have exactly as many items as the English
-- ones (a faithful rendering adds or drops nothing, BR-13); none of it counts as reviewed; the English advice and its
-- review are untouched; filling it in was not logged as an admin action, and the audit trigger is back on (BR-15).
begin;
select plan(14);

select is((select count(*)::int from public.disease_knowledge), 38, 'disease_knowledge: all 38 classes are present');

select is((select count(*)::int from public.disease_knowledge where advisory_ur is null or btrim(advisory_ur) = ''), 0,
  'advisory_ur: every class has Urdu advice');

select is((select count(*)::int from public.disease_knowledge
            where cardinality(symptoms_ur) is distinct from cardinality(symptoms)
               or cardinality(treatment_ur) is distinct from cardinality(treatment)
               or cardinality(precautions_ur) is distinct from cardinality(precautions)),
  0, 'symptoms_ur, treatment_ur, precautions_ur: the same number of items as the English lists, on every class');

select is((select count(*)::int from public.disease_knowledge
            where cardinality(symptoms_ur) = 0 or cardinality(treatment_ur) = 0 or cardinality(precautions_ur) = 0),
  0, 'Urdu lists: none is empty');

select is((select count(*)::int from public.disease_knowledge d,
                  unnest(d.symptoms_ur || d.treatment_ur || d.precautions_ur) as item
            where btrim(item) = ''),
  0, 'Urdu lists: no blank item');

-- The Urdu text is Urdu: no Latin letters slipped in (an untranslated item would show English in an Urdu report).
select is((select count(*)::int from public.disease_knowledge
            where advisory_ur ~ '[A-Za-z]'
               or array_to_string(symptoms_ur || treatment_ur || precautions_ur, ' ') ~ '[A-Za-z]'),
  0, 'Urdu text: no untranslated Latin text');

select is((select count(*)::int from public.disease_knowledge where review_status_ur <> 'pending_review'), 0,
  'review_status_ur: no Urdu advice counts as reviewed before an agronomist signs it off (BR-13)');

-- The English side, against the values 20261022080000 seeded.
select is((select count(*)::int from public.disease_knowledge where review_status <> 'pending_review' or reviewed_by is not null),
  0, 'review_status: the English review is untouched');
select is((select advisory from public.disease_knowledge where class_label = 'Apple___Apple_scab'),
  'The leaf pattern may indicate apple scab, a fungal disease that spreads readily in cool, wet spring weather. Consult an agricultural expert to confirm the diagnosis before treating.',
  'advisory: the English advice of Apple scab is unchanged');
select is((select symptoms from public.disease_knowledge where class_label = 'Potato___Late_blight'),
  array['Large, dark, water-soaked patches on leaves', 'White fungal growth on leaf undersides in humid weather', 'Rapid collapse of foliage and rotting tubers'],
  'symptoms: the English symptoms of potato late blight are unchanged');
select is((select treatment from public.disease_knowledge where class_label = 'Peach___Bacterial_spot'),
  array['Ask an agricultural expert about copper-based or other bactericide options', 'Remove badly affected twigs during dry weather'],
  'treatment: the English treatment of peach bacterial spot is unchanged');
select is((select precautions from public.disease_knowledge where class_label = 'Tomato___healthy'),
  array['Continue routine monitoring', 'Water consistently at the base of the plant'],
  'precautions: the English precautions of a healthy tomato are unchanged');

-- A migration's write has no session user, so an audited one would have left a row with no actor; an admin's rows
-- (smoke runs, earlier tests on this database) always carry one, so they are left out.
select is((select count(*)::int from public.audit_logs where target_entity = 'disease_knowledge' and actor_id is null), 0,
  'audit_logs: filling in the Urdu advice is setup, not an audited admin action');
select is((select tgenabled::text from pg_trigger where tgname = 'audit_disease_knowledge'), 'O',
  'audit_disease_knowledge: enabled again after the migration');

select * from finish();
rollback;
