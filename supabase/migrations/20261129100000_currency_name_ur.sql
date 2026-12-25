-- D21 follow-up (Plan C): an Urdu name for currencies, the one reference list C1 (20261126080000) left English-only.
--
-- D21 shows system options in the user's language, and the currency is one of them (the price fields' dropdown). The
-- admin enters both names; null means "not translated yet" and the app shows the English name, so a missing
-- translation is never a blank label. Same shape as units.label_ur: nullable, and the check refuses only a blank value
-- (an empty string would show as an empty label instead of falling back) and a runaway length.
--
-- No table, policy, grant or trigger changes:
--   * the grants on currencies are table-level (20260822090800: select to anon and authenticated, insert, update and
--     delete to authenticated), so they cover a new column;
--   * the write policies currencies_admin_insert/update/delete (latest bodies 20260926080100) admit only the admin;
--   * audit_admin_write (20261023080000, audit_reference_write('reference_data_changed')) diffs the whole row image
--     (to_jsonb), with no column list, so an admin's change to name_ur is audited like any other column (BR-15).

alter table public.currencies
  add column name_ur text constraint currencies_name_ur_check check (char_length(btrim(name_ur)) between 1 and 120);

-- Admin-curated reference data, not user content. By natural key, so the hosted project, whose PKR row already exists,
-- gets it; on a fresh local database seed.sql inserts PKR later with the same name and this update finds no row.
-- audit_reference_write ignores a write with no admin user, so this setup writes no audit row (as in 20261126080000).
update public.currencies set name_ur = 'پاکستانی روپیہ' where code = 'PKR';
