-- Local dev seed data. Run automatically by `supabase db reset` (see [db.seed] in config.toml).
--
-- Demo users are intentionally NOT seeded here: rows in `auth.users` must go through the auth
-- service (GoTrue) so passwords are hashed correctly — plain INSERTs into auth.users are not a
-- supported path. Create demo accounts via `supabase.auth.signUp` from the app, or with the
-- Supabase Studio "Add user" UI, once running locally. `public.profiles` rows are created
-- automatically for each new auth user by the `on_auth_user_created` trigger.

-- The Urdu names (name_ur, label_ur) are the same as in 20261126080000_urdu_localization.sql (D21), which fills
-- them on a project whose rows already exist; null would fall back to the English name.
insert into public.categories (name, name_ur, slug, icon) values
  ('Vegetables', 'سبزیاں', 'vegetables', 'carrot'),
  ('Fruits', 'پھل', 'fruits', 'apple'),
  ('Grains & Cereals', 'اناج اور غلہ', 'grains-cereals', 'wheat'),
  ('Dairy', 'ڈیری مصنوعات', 'dairy', 'milk'),
  ('Livestock', 'مویشی', 'livestock', 'beef'),
  ('Seeds & Saplings', 'بیج اور پودے', 'seeds-saplings', 'sprout'),
  ('Fertilizers', 'کھادیں', 'fertilizers', 'flask-conical'),
  ('Farm Equipment', 'زرعی آلات', 'farm-equipment', 'tractor')
on conflict (slug) do nothing;

insert into public.crops (name, name_ur, category) values
  ('Wheat', 'گندم', 'cereal'),
  ('Rice', 'چاول', 'cereal'),
  ('Maize', 'مکئی', 'cereal'),
  ('Sugarcane', 'گنا', 'cash_crop'),
  ('Cotton', 'کپاس', 'cash_crop'),
  ('Potato', 'آلو', 'vegetable'),
  ('Tomato', 'ٹماٹر', 'vegetable'),
  ('Onion', 'پیاز', 'vegetable'),
  ('Chili', 'مرچ', 'vegetable'),
  ('Mango', 'آم', 'fruit'),
  ('Citrus', 'ترشاوہ پھل', 'fruit'),
  ('Banana', 'کیلا', 'fruit')
on conflict (name) do nothing;

-- Reference data (§22): unit/currency dropdowns. Country/province/city and phone calling
-- codes are free text now (Phase 0.5b) and need no seed rows.

-- currencies.name_ur as in 20261129100000_currency_name_ur.sql (D21).
insert into public.currencies (code, symbol, name, name_ur) values
  ('PKR', 'Rs.', 'Pakistani Rupee', 'پاکستانی روپیہ')
on conflict (code) do nothing;

insert into public.units (code, label, label_ur, applies_to) values
  ('kg', 'Kilogram', 'کلو گرام', 'weight'),
  ('g', 'Gram', 'گرام', 'weight'),
  ('ton', 'Ton', 'ٹن', 'weight'),
  ('liter', 'Liter', 'لیٹر', 'volume'),
  ('bag', 'Bag', 'بوری', 'quantity'),
  ('dozen', 'Dozen', 'درجن', 'quantity'),
  ('piece', 'Piece', 'عدد', 'quantity'),
  ('acre', 'Acre', 'ایکڑ', 'area'),
  ('kanal', 'Kanal', 'کنال', 'area'),
  ('marla', 'Marla', 'مرلہ', 'area')
on conflict (code) do nothing;
