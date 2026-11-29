-- C1 (Plan C, decision D21): the database side of the Urdu interface.
--
--   * every user keeps their own interface language on their profile, so it follows them to another phone;
--   * the reference data the app shows by name (categories, crops, units, required documents) carries an Urdu name
--     beside the English one. Null means "not translated yet" and the app shows the English name, so a missing
--     translation is never a blank label;
--   * the disease advisory gets Urdu columns with a review status of its own. BR-13: the AI result is advisory, and the
--     text a farmer reads must have been reviewed in the language they read it in. An English review says nothing
--     about the Urdu wording, and the reverse, so neither status moves the other.
--
-- No table, policy or foreign key is added: the existing grants and policies cover the new columns.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. profiles.preferred_language
-- ---------------------------------------------------------------------------------------------------------------------

-- The owner writes it through profiles_update_own_or_admin like any other own-profile field. The guards need no change:
-- guard_profiles_role (latest body 20261122090000) refuses only named columns on the admin's own row, and this is not
-- one of them, so the admin too picks their own language; guard_profiles_admin_update (20261023080000) still refuses an
-- admin any change to another user's row other than role and suspension, so nobody sets someone else's language.
alter table public.profiles
  add column preferred_language text not null default 'en'
    constraint profiles_preferred_language_check check (preferred_language in ('en', 'ur'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Urdu names on the reference data
-- ---------------------------------------------------------------------------------------------------------------------

-- The English columns of categories, crops and units carry no length check; the Urdu ones refuse only a blank value
-- (null is the "untranslated" marker, and an empty string would show as an empty label instead of falling back) and a
-- runaway length. required_documents mirrors its English checks exactly (20261012080000).
alter table public.categories
  add column name_ur text constraint categories_name_ur_check check (char_length(btrim(name_ur)) between 1 and 120);
alter table public.crops
  add column name_ur text constraint crops_name_ur_check check (char_length(btrim(name_ur)) between 1 and 120);
alter table public.units
  add column label_ur text constraint units_label_ur_check check (char_length(btrim(label_ur)) between 1 and 120);
alter table public.required_documents
  add column label_ur text constraint required_documents_label_ur_check check (char_length(btrim(label_ur)) between 2 and 120),
  add column description_ur text constraint required_documents_description_ur_check check (char_length(description_ur) <= 500);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Urdu disease advisory, reviewed on its own (BR-13)
-- ---------------------------------------------------------------------------------------------------------------------

-- Same shape and limits as the English columns (20261022080000 and the admin API, admin/schemas.py). The text columns
-- are nullable (untranslated falls back to English); the lists default to empty, as the English ones do.
alter table public.disease_knowledge
  add column crop_ur text constraint disease_knowledge_crop_ur_check check (char_length(btrim(crop_ur)) between 1 and 120),
  add column disease_ur text constraint disease_knowledge_disease_ur_check check (char_length(btrim(disease_ur)) between 1 and 200),
  add column symptoms_ur text[] not null default '{}',
  add column treatment_ur text[] not null default '{}',
  add column precautions_ur text[] not null default '{}',
  add column advisory_ur text constraint disease_knowledge_advisory_ur_check check (char_length(btrim(advisory_ur)) between 1 and 4000),
  add column review_status_ur text not null default 'pending_review'
    constraint disease_knowledge_review_status_ur_check check (review_status_ur in ('pending_review', 'reviewed')),
  -- A review of Urdu advice that does not exist would tell the app to show "reviewed" over the English fallback.
  add constraint disease_knowledge_urdu_reviewed_has_text check (review_status_ur = 'pending_review' or advisory_ur is not null);

-- The Urdu counterpart of guard_disease_knowledge_review (20261022080000): Urdu text that is edited is no longer the
-- text that was reviewed, so it goes back to `pending_review`, even if the client sent `reviewed` again, unless the
-- same statement is the one that signs it off (pending_review -> reviewed). It reads and writes only the Urdu columns,
-- and the English guard only the English ones, so an English edit never resets the Urdu review and an Urdu edit never
-- resets the English one. Who may edit is still the disease_knowledge_admin_update policy (the admin only).
-- Invoker rights: it only rewrites NEW.
create function public.guard_disease_knowledge_urdu_review()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.review_status_ur = 'reviewed' and old.review_status_ur = 'reviewed'
     and (new.crop_ur, new.disease_ur, new.symptoms_ur, new.treatment_ur, new.precautions_ur, new.advisory_ur)
         is distinct from (old.crop_ur, old.disease_ur, old.symptoms_ur, old.treatment_ur, old.precautions_ur, old.advisory_ur) then
    new.review_status_ur := 'pending_review';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_disease_knowledge_urdu_review() from public, anon, authenticated;

-- `a_` like a_guard_disease_knowledge_review, so both guards run before set_disease_knowledge_updated_at; they touch
-- disjoint columns, so their order between themselves does not matter.
create trigger a_guard_disease_knowledge_urdu_review
  before update on public.disease_knowledge
  for each row execute function public.guard_disease_knowledge_urdu_review();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Urdu values: admin-curated reference data, not user content
-- ---------------------------------------------------------------------------------------------------------------------

-- Updates by natural key, so the hosted project, whose rows already exist, gets them. On a fresh local database the
-- categories, crops and units are inserted later by seed.sql, which carries the same Urdu names; these updates then
-- find no rows. required_documents and disease_knowledge are seeded by migrations, so they are filled here only.
-- BR-15 audits an admin's actions; filling in reference data in a migration is setup, recorded by this file, like the
-- rows' first insert, which their migrations made before the audit triggers existed (20261012080000, 20261022080000).
-- audit_reference_write already ignores a non-admin write (categories, crops, units), but the required_documents and
-- disease_knowledge triggers log any write, so they are switched off around these two updates only, inside the
-- migration's transaction: no other session can write in between, and they are back on before it commits.

update public.categories c set name_ur = v.name_ur
  from (values
    ('vegetables', 'سبزیاں'),
    ('fruits', 'پھل'),
    ('grains-cereals', 'اناج اور غلہ'),
    ('dairy', 'ڈیری مصنوعات'),
    ('livestock', 'مویشی'),
    ('seeds-saplings', 'بیج اور پودے'),
    ('fertilizers', 'کھادیں'),
    ('farm-equipment', 'زرعی آلات')
  ) as v (slug, name_ur)
 where c.slug = v.slug;

update public.crops c set name_ur = v.name_ur
  from (values
    ('Wheat', 'گندم'),
    ('Rice', 'چاول'),
    ('Maize', 'مکئی'),
    ('Sugarcane', 'گنا'),
    ('Cotton', 'کپاس'),
    ('Potato', 'آلو'),
    ('Tomato', 'ٹماٹر'),
    ('Onion', 'پیاز'),
    ('Chili', 'مرچ'),
    ('Mango', 'آم'),
    ('Citrus', 'ترشاوہ پھل'),
    ('Banana', 'کیلا')
  ) as v (name, name_ur)
 where c.name = v.name;

update public.units u set label_ur = v.label_ur
  from (values
    ('kg', 'کلو گرام'),
    ('g', 'گرام'),
    ('ton', 'ٹن'),
    ('liter', 'لیٹر'),
    ('bag', 'بوری'),
    ('dozen', 'درجن'),
    ('piece', 'عدد'),
    ('acre', 'ایکڑ'),
    ('kanal', 'کنال'),
    ('marla', 'مرلہ')
  ) as v (code, label_ur)
 where u.code = v.code;

alter table public.required_documents disable trigger audit_required_documents;
update public.required_documents r set label_ur = v.label_ur, description_ur = v.description_ur
  from (values
    ('dealer', 'business_registration', 'کاروبار کی رجسٹریشن کا سرٹیفکیٹ',
     'وہ سرٹیفکیٹ جس کے تحت آپ کا کاروبار رجسٹرڈ ہے۔'),
    ('dealer', 'business_licence', 'کاروباری لائسنس',
     'زرعی مداخل (بیج، کھاد، زرعی ادویات) کی تجارت کا آپ کا لائسنس۔'),
    ('dealer', 'other', 'دیگر معاون دستاویزات',
     'کوئی بھی اور دستاویز جو جائزے میں مدد دے۔'),
    ('expert', 'degree', 'ڈگری کا سرٹیفکیٹ',
     'آپ کی سب سے اعلیٰ متعلقہ ڈگری۔'),
    ('expert', 'experience', 'تجربے کا سرٹیفکیٹ',
     'آپ کے پیشہ ورانہ تجربے کو ظاہر کرنے والا خط یا سرٹیفکیٹ۔'),
    ('expert', 'institution', 'ادارے سے وابستگی کی دستاویز',
     'اس ادارے کا خط یا کارڈ جس سے آپ وابستہ ہیں۔'),
    ('expert', 'other', 'دیگر پیشہ ورانہ دستاویزات',
     'کوئی بھی اور دستاویز جو جائزے میں مدد دے۔')
  ) as v (role, code, label_ur, description_ur)
 where r.role = v.role::public.application_role and r.code = v.code;
alter table public.required_documents enable trigger audit_required_documents;

-- Crop and disease names only: they are names, not advice. The Urdu symptoms, treatment, precautions and advisory are
-- phase C1b, written and reviewed by a qualified agronomist; until then the report shows the English advice.
-- "کنگی" is rust and "جھلساؤ" blight, as the Punjab agriculture extension service names them (گندم کی کنگی,
-- آلو کا اگیتا / پچھیتا جھلساؤ).
alter table public.disease_knowledge disable trigger audit_disease_knowledge;
update public.disease_knowledge d set crop_ur = v.crop_ur, disease_ur = v.disease_ur
  from (values
    ('Apple___Apple_scab', 'سیب', 'کھرنڈ (ایپل اسکیب)'),
    ('Apple___Black_rot', 'سیب', 'سیاہ سڑن'),
    ('Apple___Cedar_apple_rust', 'سیب', 'سیڈر ایپل کنگی'),
    ('Apple___healthy', 'سیب', 'صحت مند'),
    ('Blueberry___healthy', 'بلیو بیری', 'صحت مند'),
    ('Cherry_(including_sour)___Powdery_mildew', 'چیری (کھٹی چیری سمیت)', 'سفوفی پھپھوندی'),
    ('Cherry_(including_sour)___healthy', 'چیری (کھٹی چیری سمیت)', 'صحت مند'),
    ('Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot', 'مکئی', 'سرکوسپورا پتوں کے دھبے (سرمئی دھبے)'),
    ('Corn_(maize)___Common_rust_', 'مکئی', 'عام کنگی'),
    ('Corn_(maize)___Northern_Leaf_Blight', 'مکئی', 'شمالی پتوں کا جھلساؤ'),
    ('Corn_(maize)___healthy', 'مکئی', 'صحت مند'),
    ('Grape___Black_rot', 'انگور', 'سیاہ سڑن'),
    ('Grape___Esca_(Black_Measles)', 'انگور', 'ایسکا (سیاہ خسرہ)'),
    ('Grape___Leaf_blight_(Isariopsis_Leaf_Spot)', 'انگور', 'پتوں کا جھلساؤ (آئسیریوپسس کے دھبے)'),
    ('Grape___healthy', 'انگور', 'صحت مند'),
    ('Orange___Haunglongbing_(Citrus_greening)', 'مالٹا', 'ہوانگ لونگ بنگ (سٹرس گریننگ)'),
    ('Peach___Bacterial_spot', 'آڑو', 'بیکٹیریائی دھبے'),
    ('Peach___healthy', 'آڑو', 'صحت مند'),
    ('Pepper,_bell___Bacterial_spot', 'شملہ مرچ', 'بیکٹیریائی دھبے'),
    ('Pepper,_bell___healthy', 'شملہ مرچ', 'صحت مند'),
    ('Potato___Early_blight', 'آلو', 'اگیتا جھلساؤ'),
    ('Potato___Late_blight', 'آلو', 'پچھیتا جھلساؤ'),
    ('Potato___healthy', 'آلو', 'صحت مند'),
    ('Raspberry___healthy', 'راس بیری', 'صحت مند'),
    ('Soybean___healthy', 'سویابین', 'صحت مند'),
    ('Squash___Powdery_mildew', 'کدو', 'سفوفی پھپھوندی'),
    ('Strawberry___Leaf_scorch', 'اسٹرابیری', 'پتوں کا جھلسنا (لیف اسکارچ)'),
    ('Strawberry___healthy', 'اسٹرابیری', 'صحت مند'),
    ('Tomato___Bacterial_spot', 'ٹماٹر', 'بیکٹیریائی دھبے'),
    ('Tomato___Early_blight', 'ٹماٹر', 'اگیتا جھلساؤ'),
    ('Tomato___Late_blight', 'ٹماٹر', 'پچھیتا جھلساؤ'),
    ('Tomato___Leaf_Mold', 'ٹماٹر', 'پتوں کی پھپھوندی'),
    ('Tomato___Septoria_leaf_spot', 'ٹماٹر', 'سپٹوریا پتوں کے دھبے'),
    ('Tomato___Spider_mites Two-spotted_spider_mite', 'ٹماٹر', 'دو دھبوں والی لال مکڑی'),
    ('Tomato___Target_Spot', 'ٹماٹر', 'ٹارگٹ اسپاٹ (نشانہ نما دھبے)'),
    ('Tomato___Tomato_Yellow_Leaf_Curl_Virus', 'ٹماٹر', 'ٹماٹر کا پیلا پتہ مروڑ وائرس'),
    ('Tomato___Tomato_mosaic_virus', 'ٹماٹر', 'ٹماٹر کا موزیک وائرس'),
    ('Tomato___healthy', 'ٹماٹر', 'صحت مند')
  ) as v (class_label, crop_ur, disease_ur)
 where d.class_label = v.class_label;
alter table public.disease_knowledge enable trigger audit_disease_knowledge;
