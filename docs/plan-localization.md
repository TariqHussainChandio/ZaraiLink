# Plan C: Urdu localization

> Part of the plan of record ([`docs/plan.md`](plan.md), decision D21). Plan C puts every user-facing part of
> ZaraiLink into Urdu, laid out right-to-left. It starts from the stable tag `v1.0.0` (main `ba7250d`, the version
> presented at the viva), which remains the rollback point. Lanes, contracts and merge order: `docs/plan.md` §3–§5.

## 1. Where the repository stands

| Area | Today | Verdict |
|---|---|---|
| Translation library | None | Build (`i18next`, `react-i18next`, `expo-localization`) |
| App text | About 1,300 hard-coded English strings in 389 files (labels, titles, empty states, zod messages) | Change: move to per-module `i18n/en.json` + `ur.json` |
| API errors | The app maps the error `code` to text (`frontend/services/api/errors.ts`, `errorMessage()`) | Keep; translate the map |
| Notifications | Stored as `type` + `payload`; the app writes the text | Keep; translate in the app |
| Status words | `frontend/common/constants/status.ts`, `labels.ts`, `frontend/common/orders/utils/orderCopy.ts` | Keep; translate |
| Layout direction | Left-to-right only; 29 left/right styles, 19 arrow icons | Change: start/end styles, a direction-aware icon |
| Fonts | Atkinson Hyperlegible Next and Barlow Semi Condensed (Latin only) | Add Noto Nastaliq Urdu with taller line heights |
| Reference names | English only (categories, crops, provinces, cities, units, required documents) | Add `name_ur` |
| AI report | English disclaimer (`backend/app/ai/service.py`) and `disease_knowledge` text | Add Urdu fields with their own review status (BR-13) |
| Emails | English (`backend/app/common/notifications/emails.py`) | Urdu templates chosen by `preferred_language` |
| Admin console | English | The admin may choose Urdu like everyone else (maintainer, 2026-11-25); the admin screens' own text is not translated (frozen) and falls back to English |

## 2. Phases

| Phase | Lanes | Outcome |
|---|---|---|
| **C0 Foundation** | `zl-app-core`, `zl-devops` | **Built 2026-11-25; proven on a real phone the same day:** the language chips in the Appearance tile, the right-to-left restart in both directions, Nastaliq text. i18next in `frontend/config/i18n.ts`, where each module registers its own namespace (`registerTranslations`), so shared code never imports a module; the persisted `frontend/state/languageStore.ts` (the first launch follows the phone); `frontend/hooks/useLanguage.ts` with `useApplyLanguage()` at the root, which sets the direction and restarts once with `reloadAppAsync()` from `expo` (no `expo-updates`), and stops instead of looping if a restart didn't take; `urduTypography` (Nastaliq, line height twice the size, figures stay Barlow) chosen by `ThemeProvider`; the `expo-localization` plugin and the Nastaliq font in `app.config.ts`; `BackIcon`, `NextIcon` and `PreviousIcon` mirrored in right-to-left. React Native already mirrors `left`/`right` and `row` (`swapLeftAndRightInRTL`), so styles needed no change. The Language choice sits in the Appearance tile for every role, behind the `EXPO_PUBLIC_URDU_PREVIEW` capability flag; Jest stays in English |
| **C1 Database** | `zl-db` | **Built 2026-11-26, local only (not pushed).** `20261126080000_urdu_localization.sql` adds `profiles.preferred_language` (`en`/`ur`, each user sets only their own, the admin included), nullable Urdu names on categories, crops, units and required documents and Urdu crop and disease names on all 38 `disease_knowledge` classes as reference data (`seed.sql` carries the same), and empty Urdu advice columns with their own `review_status_ur`, which an Urdu edit resets and an English edit leaves alone. **C1b built 2026-11-26, local only, Urdu advice pending agronomist review:** `20261126090000_urdu_disease_advice.sql` fills the Urdu symptoms, treatment, precautions and advisory of all 38 classes from the English text, item for item, with every `review_status_ur` still `pending_review`. Both pass their tests on the local stack; not pushed and not committed. Hosted push only with the maintainer's OK, after a backup |
| **C2 Backend** | `zl-backend-core`, `zl-ai`, `zl-comms`, `zl-accounts` | **Built, local only (not committed).** The request language from `Accept-Language` (`backend/app/common/language.py`: `get_language`, `pick`, `pick_optional`, `pick_list`); categories in Urdu (the admin's category routes: see the admin localization below); units; required documents, the dealer and expert ones included; the AI report and disclaimer in Urdu, each with its own BR-13 review status by language; consultations; Urdu emails chosen by `preferred_language`; the profile `PATCH` accepts `preferred_language`; OpenAPI and the generated client regenerated |
| **C3 Text and Urdu** | one lane per module (`zl-accounts`, `zl-commerce`, `zl-comms`, `zl-farmer`, `zl-buyer`, `zl-dealer`, `zl-expert`, `zl-ai`, `zl-inventory-app`, `zl-app-core`) | **Built for every user-facing module, local only (not committed).** Each module's strings in `frontend/<module>/i18n/{en,ur}.json`, used with `useTranslation('<module>')`; plurals and placeholders through i18next. The admin screens were left out here and localized afterwards (below). Urdu is a draft until a native speaker reviews it (disease knowledge: an agronomist) |
| **C4 Gates and docs** | `zl-backend-core`, `zl-devops`, `zl-orchestrator`, `zl-verifier` | **Built 2026-11-28, local only (not committed).**<br>`zl-verifier` gave VERIFIED WITH FINDINGS: 603 real-stack tests, 1,897 pgTAP tests, 2,362 Jest tests, and two-user proofs on `preferred_language`. Its three medium findings are fixed: the profile save now finishes before the restart; `preferred_language` is adopted from the profile, and a pick made on the device is pushed back to it; a guest's cache is dropped at sign-in. A flag-off test was added. At sign-off the admin got English from the server on every route; the admin localization below replaces that.<br>Gates: a strict `urdu-text` rule in the reality gate. It checks the key set, non-empty Urdu and matching `{{placeholders}}` for every namespace, in plain Python, because `i18next-cli status` cannot see keys used through the module wrappers. The `i18n-literals` ratchet (`eslint-plugin-i18next` `no-literal-string`, JSX text, `scripts/eslint-i18n.config.js`) has a baseline of 3: the brand twice and `Rs`. Both are wired into CI and `npm run reality`.<br>Docs: the register row, the code map and this table.<br>Not done: the Field Manual, the per-screen device walk in Urdu, and a release build |

**Admin localization (2026-11-28).** The maintainer asked to "also localize the admin"; the admin freeze is lifted for
localization only. Built locally, not committed. **Signed off by `zl-verifier` on 2026-11-29: VERIFIED WITH
FINDINGS** (2 Low, fixed 2026-11-29 with tests: blank and trimmed Urdu text in the admin required-documents and disease-knowledge
schemas). Evidence: `npm test` 2,387 passed; pgTAP 27 files, 1,897 pass; real stack 608 passed;
`test_smoke_admin_audit.py` 18 and the authorization matrix 206 passed; the verifier's own two-user probe 73/73: only
the admin can write `*_ur` fields or call review-urdu (a farmer and a buyer get 403, nothing is written and no audit
row appears), each admin Urdu write and Urdu review is audited with the admin as actor (BR-15), and an edit re-opens
only its own language's review.

| Lane | Built |
|---|---|
| `zl-admin` | The `admin` namespace: 723 keys across the 20 admin screens, the menu and the navigator. Bilingual edit forms (English and Urdu side by side) for categories, units, required documents and disease knowledge; the Urdu review sign-off route `POST /api/v1/admin/disease-knowledge/{class_label}/review-urdu`; `UrduTextField` (right-to-left, Nastaliq) for the Urdu fields; dealer-application reads follow the admin's language |
| `zl-commerce` | `GET /api/v1/marketplace/admin/categories` returns the raw English and Urdu names for editing; `name_ur` on category create and update; the admin's other category reads follow its language |
| `zl-accounts` | `UnitRow.label_ur` in the admin unit editor |
| `zl-expert` | The admin's expert reads follow its language again |
| `zl-backend-core` | OpenAPI and the generated client regenerated; the `i18n-literals` gate now covers the admin screens, baseline still 3 |

**Known gaps and follow-ups** (C0–C3 are not done in the §5 sense until these close or are accepted):
- A native speaker reviews all the Urdu text; until then it is a draft.
- An agronomist reviews the Urdu advice of the 38 `disease_knowledge` classes; every `review_status_ur` stays
  `pending_review` until then (BR-13).
- The inventory API's refusal messages stay English.
- Crop names are translated on the device only; the server keeps English crop names, because the crop filter matches
  on them.
- `crops.name_ur` is seeded but no route serves it; every screen translates crop names on the device instead, through
  the shared `cropLabel()` (2026-11-29, consultations and the admin included). Pick one source of truth in a follow-up.
- A disease report can mix languages field by field (for example English advisory with Urdu symptoms) when only part
  of the Urdu advice exists. The review status stays correct; whether that mix is acceptable is a UX decision.
- The Urdu review records no reviewer column: who signed it off and when live only in the audit log, and the
  disease-knowledge edit screen shows the review date for the English text only.
- No screen reads the public currency list (`GET /api/v1/reference-data/currencies`); prices print the literal "Rs". The
  currency's Urdu name (`20261129100000`) is entered and seen in the admin editor only, until a screen offers a
  currency choice (zl-verifier, 2026-11-29, finding 4).
- The admin's reference-data rows read is public and includes `label_ur`. Intended: anonymous users may already
  select that table.
- No Urdu email has yet been sent through Gmail (G1); the templates are proven by backend tests only.
- Device walk in Urdu (2026-11-29, emulator against the local stack, every role): Nastaliq text was cut in boxes that
  hug their words (buttons, tabs, badges, captions, field labels) and clipped at the top and bottom of a line. Fixed:
  the Urdu line height is now the font's own 2.5x (`urduTypography`); the theme's `fitText` (a trailing space) and
  `singleLine` (one line in Urdu) stop Android's line breaker from hiding a last word that fits; `formatRs` joins "Rs"
  to the amount with a no-break space. Closed 2026-11-29 (system options in Urdu, above):
  units show by their label ("فی بوری", the picker too), the province and country on a place line read in Urdu, the
  cart is "کارٹ" everywhere, and consultation cards and pickers show the crop in Urdu. Still open: English typed text
  in an Urdu field takes the taller Urdu line. Not yet done: a release build in Urdu.
- Three policy-mutation survivors on the dealer and expert document policies predate Plan C; follow-up for `zl-db`.
- Deployment order: the hosted migrations (`20261126080000`, `20261126090000`, `20261129100000`) must be pushed, with the maintainer's
  OK, before the new backend runs against the hosted project, which otherwise lacks the `*_ur` and
  `preferred_language` columns.

## 3. Conventions for C2 and C3 (every lane follows these)

**App text (C3).** The pattern is the one the profile module set up in C0 (`frontend/common/profile/i18n/`):
- Each module keeps its text in `frontend/<module>/i18n/en.json` and `ur.json`, with the same keys in both, nested by
  screen or component (`{ "cartScreen": { "title": "Cart", "empty": "…" } }`). Next to them, `translations.ts` calls
  `registerTranslations('<namespace>', { en, ur })` from `frontend/config/i18n.ts` and exports
  `use<Module>Text()`, which returns `useTranslation('<namespace>').t`. The namespace is the module's folder name
  (`marketplace`, `orders`, `farmer`, `inventory`…).
- Shared code (`frontend/common/components`, `constants`, `navigation`, `services/api/errors.ts`) uses the `common`
  namespace, kept in shared config (`frontend/config/commonText.ts` with `useCommonText()`, `commonText()` and
  `lazyText()`, and the text in `frontend/config/locales/common.{en,ur}.json`), which `zl-app-core` owns. It is not
  under `frontend/common/`, because the reality gate treats every `frontend/common/<folder>` as a feature module.
- In code: `const t = useOrdersText();` then `t('cartScreen.title')`. Placeholders use `t('x', { count, name })`,
  plurals use `_one` / `_other` keys. Never join translated pieces with `+`.
- Text outside React (zod messages, label maps): turn the constant into a function that takes `t`, or call
  `i18n.t('<ns>:key')` lazily at render time. Never at import time, because the language isn't set yet then.
- **System options and typed input (maintainer, 2026-11-29).** A system option (a unit, category, province, the
  country, a crop, a status, any fixed list the app offers) is stored as its stable English value or code and shown in
  the reader's language: `useUnitLabel()` (`frontend/common/reference-data`), `provinceLabel()`, `countryLabel()` and
  `placeLabel()` (`frontend/common/constants/locations.ts`), `cropLabel()` (`frontend/common/constants/crops.ts`), and the
  status vocabulary. What a person types (names, listing titles and descriptions, the village, city and street,
  messages, a dealer's own inventory unit) is saved and shown exactly as typed, never translated. The admin enters each
  reference name in both languages side by side: categories, units, currencies (`currencies.name_ur`,
  `20261129100000`), required documents and disease knowledge.
- Not translated: brand names (ZaraiLink) and the "Rs" symbol.
- Urdu: plain, everyday Pakistani Urdu as a farmer reads it; agricultural terms as the Punjab extension service uses
  them; English loanwords where Urdu speakers use them (آرڈر، ڈیلر، ایپ). Keep the meaning, not word-for-word.
- Tests run in English and still find text by English, so existing tests keep working. Each lane adds at least one
  test that renders a screen in Urdu (`i18n.changeLanguage('ur')`) and finds Urdu text.

**Server language (C2).** The app sends `Accept-Language: en|ur` on every API call (`frontend/services/api/client.ts`).
The backend reads it once (`get_language` dependency in `backend/app/common/`), and each owning lane returns the Urdu
column when the language is `ur` and it isn't null, otherwise the English. The response shapes don't change. The
persisted query cache includes the language in its `buster`, so switching language never shows the other language's
cached names. Emails use `profiles.preferred_language`, which the app saves when the person changes language (signed
in).

## 4. Rules for this plan

- **Not translated:** text people type themselves (listing titles, chats, reviews). Digits stay Western (`Rs 1,500`).
- **Fallback:** a missing Urdu string or `name_ur` falls back to English. It never shows a key or an empty label.
- **BR-13:** Urdu AI advice that hasn't been reviewed says so, just like the English.
- **Tests:** existing tests run in English; new tests cover Urdu and right-to-left on the key screens.

## 5. Done means

Every role is used in Urdu on a real phone against the local stack, then in a release build: the layout mirrors,
Nastaliq text isn't clipped, reference names show in Urdu, and an email arrives in Urdu. Switching back to English
restores everything. `zl-verifier` signs off before the merge.
