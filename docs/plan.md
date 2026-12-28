# ZaraiLink Plan of Record

> **Status (2026-11-19): final integration for submission, on branch `integration/final`.**
> - **A8 (local accessibility pass)** committed `ff45ac9`; the B6 leftovers (local-only release build switch, IMS
>   airplane-mode steps) `01ca422`.
> - **Rate Board redesign merged** (`0eeda13`, D15–D17) onto B1–B5, A5–A7 and the local A8 work: merge `f1047c3`.
>   The teammate's look everywhere, the behaviour built since kept (A4/B3 dispatch, A5 context, A6 report, A7 audit,
>   B4/B5 inventory). Inventory: B4 wins over the pre-B4 screens; the dealer dashboard opens the inventory system only
>   for an approved dealer. Toast and Snackbar, and ScreenState and QueryState, both stay for now (one of each is
>   follow-up work). OpenAPI, the client and the authorization snapshot regenerated (`/disease/crops`: any signed-in role).
> - **D18 guest browsing** built (in the working tree for the maintainer's review): the market is open without an
>   account, checkout and messaging ask for one, and the cart survives sign-in. Proven on the emulator against the real
>   stack, guest to placed order.
> - **Checks:** tsc, eslint, Jest 2202, backend unit 1021, reality gate; backend real stack 601 passed, 0 failed (the
>   first run's 7 failures were tests left behind by B3, A6 and A7 renames, plus 5 operations no test called, among them
>   the merged `/disease/crops`; tests updated, no assertion weakened); fresh debug and release builds walked on the
>   Pixel 8 emulator (guest to placed order).
> - **Hosted database (2026-11-20, maintainer's request):** restarted (it had stopped answering; now Postgres 17.11) and
>   the 11 A4–B5 migrations pushed with `npx supabase db push` (69 in step, latest `20261025090000`), after a dry run
>   and a read-only check that its audit log held no row the A7 rename would touch. Its only account is the
>   maintainer's admin; there are no listings or orders. Advisors: only the documented expected findings, plus
>   leaked-password protection (an Auth dashboard toggle) still off.
> - **Not done:** hosted deployment of the API, release signing and EAS,
>   Sentry and backups (G5, G3), the per-role TalkBack and dark-mode pass, usability testing with real users, B6's
>   fresh-context attack, the agronomist's review of the disease texts.

> **Earlier status (2026-10-18): testing stage, phase by phase.** Phases A4–A8 and B0–B5 were first written as code only
> (2026-10-10/11, the maintainer's call); since 2026-10-11 each is tested, security-checked by a fresh-context verifier,
> walked on the emulator (since 2026-10-12, after a fresh rebuild) and committed, one commit per phase on
> `phases/b1-b5` (draft PR #36, merging after B5).
> - **Done:** A4 + B0 (PR #35 merged, `a2bf62c`); B1 `ca3f80d` (inventory data model); A5 `8b8f286` (conversations
>   only on a real relationship); A6 `4bc44e1` (AI report with the consultation, expert assessment apart, farmers only);
>   B2 `573dac2` (inventory API; atomic purchase writes); B3 `ae47437` (dispatch deducts once, an IMS fault never breaks
>   the marketplace, exact stock server-side only); A7 `235ab02` (every admin action audited by the database under
>   its §51 name; the admin reaches no inventory); B4 `14f626d` (the inventory app, approved dealers only,
>   readable offline, the device cache and a remembered role wiped on sign-out).
> - B5 `3b2e490` (reports, exports through a signed link, reconciliation holding over a scripted month).
> - **Next:** A8 (accessibility; its 8 failing farmer screen tests and the Toast/ScreenState work are A8's); then A9 and
>   B6. PR #36 (B1–B5, A5–A7) waits on the maintainer's OK to merge.
> - **Waiting on the maintainer:** the hosted `db push` of A4's two migrations and of B1–B3 and A7 (each checked
>   read-only first; A7's needs a check that no hosted audit row has a non-snake_case action); an agronomist's review
>   of the 38 disease-knowledge entries; a licence-clear real leaf photo for the real-photo test.
> - **Decisions recorded in testing:** the database writes every admin audit row (A6, A7); D6/D7 trade-off when the
>   IMS is locked past its bound (`plan-inventory.md` B3); a listing with no product link answers availability from
>   its own quantity.

> **Earlier status (2026-10-05).**
> A0 to A3 closed (A3a PR #25 `59d57fc`; A3b PR #28 `1c57d38`); wave 4 under way: A4 (dispatch)
> and B0 (inventory boundary) built together, B1 next. The A3b
> migration is on the hosted project too (pushed 2026-10-05, 59 migrations in step); the reauthentication and
> email-change templates are pushed (`config push`, 2026-10-05), and the API's decision email reached a real inbox
> through Gmail. The A3a migration is on the hosted project (pushed 2026-10-04).
> - **A0** (PR #13): the hosted project matches the repository (56 migrations with the reference data) and Auth is
>   configured as code (`supabase/config.toml` through `npx supabase config push`: email codes sent by Gmail SMTP,
>   Supabase's password rules, reauthentication for old sessions, phone sign-up off).
> - **Before A1** (PR #14, migration `20260928090000`, pushed to the hosted project): an expert can no longer approve
>   themselves, and an admin can no longer edit or delete any listing unaudited (BR-15).
> - **A1, modular restructure** (PR #15, merge commit `8ddd846`): the code is in the SRDS module layout (section 2),
>   with no behaviour change; the strict `module-boundary` rule is at zero, and `zl-verifier` signed it off after four
>   rounds (`docs/plan-ecommerce.md` A1).
> - **A2, design system and app shell** (PR #22, merge commit `64fa667`): the theme, components and five role shells
>   from the approved design system (D14), with the strict `raw-style` and `header-right` rules at zero; proven on the
>   Pixel 8 emulator as each role, in light and dark. `zl-verifier` signed it off in its fourth round, and narrower
>   checks of the follow-up fixes left nothing above Low (`docs/plan-ecommerce.md` A2). The same PR patched transitive
>   npm advisories that newly failed the dependency scan.
> - An early build of A3's account status, email-only sign-in and Application Status screen is parked, unmerged, on
>   branch `wip/a3-account-status` (its migration is not pushed); A3 ports it by hand with `scripts/a1/moves.json`.
> - **A8, UI/UX rollout, brought forward (started 2026-11-08):** a read-only audit of all 78 screens found 103
>   problems, and the maintainer chose a new look, Rate Board (D15), with D16 and D17 settling the scan scope and admin
>   role changes. Stage 1 (theme and shared components) comes first; the screens then follow lane by lane. Audit
>   findings that need the API or the database (order numbers; reasons for order and admin actions; seller bank
>   details; reply notifications) are separate tasks, waiting for a local Supabase stack, which needs Docker on this
>   machine.
>
> D2–D4 decided. The requirements are [`docs/srds.md`](srds.md),
> traced requirement by requirement in [`docs/status/srds-traceability.md`](status/srds-traceability.md); this
> plan follows it strictly. It is split into two plans that share one module map and one set of agents:
>
> - **Plan A — ZaraiLink e-commerce platform:** [`docs/plan-ecommerce.md`](plan-ecommerce.md)
> - **Plan B — Dealer Inventory Management System (IMS):** [`docs/plan-inventory.md`](plan-inventory.md)
>
> The app is English only. Application data and files live in Supabase (PostgreSQL and Storage); GitHub holds
> source code only. The rules in [`AGENTS.md`](../AGENTS.md) apply to every task: a real path must run, no stubs,
> evidence, two-key verification, a truthful feature register, stop-and-ask before any outside service. The
> previous P0–P14 program ([`docs/process/standardization-plan.md`](process/standardization-plan.md)) is history;
> its P0–P7 results carry over.

## 1. How the work is organised

Every phase is split into **lanes**. A lane is one module (or one shared layer) with its own folders, its own
agent, and a written list of what it may change. Lanes in the same phase run at the same time; they meet only at
**contracts** (section 5) that are agreed before the phase starts. A phase ends when every lane is done and a
fresh-context verifier has signed it off.

```
Phase start ──► task cards per lane ──► lanes work in parallel ──► integration checkpoint ──► verifier ──► phase done
                 (contracts agreed)      (own folders only)          (contract tests green)     (two-key)
```

Rules that keep parallel lanes from colliding:

1. **Own folders only.** A lane edits only the folders listed as its own (section 3). Anything else goes to the
   owning lane as a request in the phase task card.
2. **One migration writer.** Only `zl-db` writes `supabase/migrations/` and `supabase/tests/`. Other lanes send it
   a schema request: tables, columns, policies, and the two-user proof they need.
3. **One contract writer.** Only `zl-backend-core` regenerates `backend/openapi.json` and the generated client
   (`npm run api:generate`), once per checkpoint, after the API lanes have merged.
4. **Public entry points.** Code outside a module imports only its `index.ts` (frontend) or `service.py` and
   `schemas.py` (backend). Shared layers (`navigation/`, `services/`, `state/`, `hooks/`, `common/components/`)
   see modules as types only; `navigation/` may also mount a module's screens. The strict `module-boundary` rule
   of `scripts/check_reality.py` (A1) fails anything else.
5. **Branch per lane, merge at the checkpoint.** Each lane works on `<phase>/<lane>` and rebases on the phase
   branch; the orchestrator merges lanes in the task card's order (database, then API, then app).
6. **Nothing but code in git.** Model weights, exports, backups, uploads and test data never go into the
   repository or a GitHub release; they belong in Supabase Storage or the database.

## 2. Target repository layout (SRDS §38–§43)

Top-level modules exactly as the SRDS names them. Features several roles use (marketplace, cart and orders,
payments, reviews, messaging, notifications, consultations, sign-in and registration, profile) live in `common/`,
one sub-folder each, because none of them belongs to a single role (SRDS §42; decision D1).

```
frontend/                                   backend/app/
├── admin/  farmer/  dealer/  buyer/         ├── admin/  farmer/  dealer/  buyer/
├── expert/                                  ├── expert/
├── ai/                                      ├── ai/            (model, inference, AI report)
├── inventory/      (the separate IMS app)   ├── inventory/     (IMS API, dispatch sync)
├── common/                                  ├── common/
│   ├── components/ forms/ validation/       │   ├── errors, problem_details, pagination,
│   ├── types/ constants/ formatting/        │   │   idempotency, openapi, logging, observability
│   ├── error-handling/ loading/             │   ├── marketplace/ orders/ payments/ reviews/
│   ├── permissions/ api/                    │   ├── messaging/ notifications/ consultations/
│   ├── auth/ profile/                       │   └── profile/ reference_data/
│   ├── marketplace/ orders/ payments/       ├── auth/          (JWT/JWKS, roles, approval checks)
│   ├── reviews/ messaging/                  ├── database/      (Supabase clients)
│   └── notifications/ consultations/        ├── storage/       (signed URLs, uploads)
├── theme/                                   ├── middleware/    (request id, rate limit, headers)
├── navigation/  services/  state/           ├── config/
└── hooks/  utils/  assets/  config/         └── main.py
```

Every feature folder (a role module or `common/<feature>`) has the same inside: frontend `screens/ components/
services/ hooks/ types/ index.ts`; backend `router.py service.py repository.py schemas.py`. Tests sit beside the
code they test (frontend) or mirror the module (`backend/tests/<module>/`). pgTAP stays in
`supabase/tests/database/` and `supabase/config.toml` stays where it is, because the Supabase CLI requires both.
Cross-stack real-path tests go in a top-level `tests/<module>/`.

**Built in A1 (2026-09-28)** for the code that exists today; each module folder has a `README.md` (what it owns, its
public API, the tables it uses). Three shared folders the tree above does not show: `common/analytics` (every
role's dashboard numbers, until a phase splits it per role), frontend `common/reference-data` (backend
`common/reference_data`) and frontend `testUtils/`. Folders with no code yet appear in the phase that fills them:
backend `buyer/`, `storage/` and `inventory/` (B0 carves it out of `dealer/`), and frontend
`common/{forms,validation,formatting,error-handling,loading,permissions,api}` (A2). The explicit old-to-new file
list was `scripts/a1/moves.json`, used to port older branches (A3, B0); the one-off A1 and A2 scripts were removed on
2026-11-20 and remain in the git history.

## 3. Lanes and agents

Agents are defined in `.claude/agents/` (one file each, listing the folders they own). Skills in `.claude/skills/`
give them domain know-how; `CLAUDE.md` maps work types to skills.

| Lane / agent | Owns (write access) | Plans |
|---|---|---|
| `zl-orchestrator` | task cards, phase branches, `docs/plan*.md`, merge order | A, B |
| `zl-db` | `supabase/migrations/`, `supabase/tests/`, `supabase/seed.sql`, `docs/database/` | A, B |
| `zl-backend-core` | `backend/app/{auth,database,storage,middleware,config}`, backend core in `backend/app/common/`, `backend/app/main.py`, `backend/openapi.json`, the generated client, `scripts/` gates | A, B |
| `zl-app-core` | `frontend/{theme,navigation,services,state,hooks,utils,assets,config,testUtils}`, `frontend/common/{components,forms,validation,types,constants,formatting,error-handling,loading,permissions,api}` | A, B |
| `zl-accounts` | `frontend/common/{auth,profile}`, `backend/app/common/profile` (sign-in, registration, application status, account security) | A |
| `zl-commerce` | `frontend/common/{marketplace,orders,payments,reviews,reference-data,analytics}`, `backend/app/common/{marketplace,orders,payments,reviews,reference_data,analytics}` | A, B |
| `zl-comms` | `frontend/common/{messaging,notifications}`, `backend/app/common/{messaging,notifications}`, email templates | A |
| `zl-farmer` | `frontend/farmer`, `backend/app/farmer` | A |
| `zl-buyer` | `frontend/buyer`, `backend/app/buyer` | A |
| `zl-dealer` | `frontend/dealer`, `backend/app/dealer` (the dealer's marketplace side) | A, B |
| `zl-expert` | `frontend/expert`, `frontend/common/consultations`, `backend/app/expert`, `backend/app/common/consultations` | A |
| `zl-admin` | `frontend/admin`, `backend/app/admin` | A, B |
| `zl-ai` | `frontend/ai`, `backend/app/ai`, `scripts/fetch_model_weights.py`, model metadata | A |
| `zl-inventory-api` | `backend/app/inventory` | B |
| `zl-inventory-app` | `frontend/inventory` | B |
| `zl-devops` | `.github/`, `app.config.ts`, `eas.json`, release scripts | A, B |
| `zl-verifier` | nothing: reads, runs, reports; fresh context every time | A, B |

## 4. Order of work (waves)

Plan B starts once Plan A's restructure (A1) and dealer approval (A3) exist; from then on the plans run side by side.

| Wave | Plan A (e-commerce) | Plan B (IMS) |
|---|---|---|
| 1 | A0 Baseline and readiness | — |
| 2 | A1 Modular restructure | — |
| 3 | A2 Design system and shell · A3 Accounts, registration, approval | — |
| 4 | A4 Marketplace, orders, dispatch | B0 Inventory boundary · B1 Inventory data model |
| 5 | A5 Messaging and notifications · A6 AI advisory and expert assessment | B2 Inventory API · B3 Marketplace sync |
| 6 | A7 Admin moderation and audit | B4 IMS app |
| 7 | A8 UI/UX rollout and accessibility | B5 Reports, analytics, reconciliation |
| 8 | A9 Hardening and release | B6 IMS verification and release |

## 5. Contracts between lanes and plans

Agreed before the phase that needs them. Each has a contract test, so a lane can build against it alone.

| Contract | Producer → consumer | Shape | Phase |
|---|---|---|---|
| Account status | `zl-db`, `zl-backend-core` → every lane | `profiles.account_status` (`pending`, `approved`, `rejected`) for dealers and experts; SUSPENDED stays `profiles.is_suspended` (maintainer, 2026-10-04). DB helpers `is_account_approved()`, `is_approved_dealer()`, `is_approved_expert()`, `caller_role()`, `is_seller_role(id)`; a decision only through `decide_account_status()` (aal2, audited in the same transaction). API: every `get_current_user` and `require_role` dependency admits a dealer or expert only when approved (403 `account_not_approved`); `get_current_user_any_status` and `require_role_any_status` for the few routes a pending user needs; a session from before the approval gets 403 `sign_in_again` | A3 (done, PRs #25 and #28) |
| Applications | `zl-db`, `zl-backend-core` → `zl-accounts`, `zl-admin`, `zl-dealer`, `zl-expert` | `profiles.application_submitted_at` (pending without it is a draft, with it under review and frozen); `required_documents` (admin, aal2, audited); dealer `dealer_profiles` + `dealer_documents` in the private `dealer-documents` bucket, expert `experts` + `expert_documents` in `expert-documents`; a document names the caller's own upload, its type and size from Storage; `submit_application()` checks completeness, files included; every change to an application takes the owner's profile row (`lock_editable_application()`). API: `/dealer/application`, `/expert/application` (+ `/documents`), `/profile/application/{required-documents,submit}`, admin `/admin/dealer-applications`, `/admin/required-documents`; decisions return `email_delivered`; errors `application_incomplete`, `application_locked` | A3 (A3b, PR #28) |
| Module public API | each module → the others | frontend `index.ts` exports; backend `service.py` functions; no deep imports | A1 |
| OpenAPI document | API lanes → app lanes | `backend/openapi.json` and the generated client, regenerated at each checkpoint | all |
| Order dispatched event | `zl-commerce` → `zl-inventory-api` | an `order_events` row (`id`, `order_id`, `order_item_id`, `seller_id`, `listing_id`, `quantity`, `type = 'dispatched'`, `inventory_applied_at`, `created_at`) written in the dispatch transaction, unique per order line; server side only (no client grant). While today's `inventory` is the stock the cut runs in the same transaction and `inventory_applied_at` is set; B3 moves the cut to the IMS and applies the rows where it is null | A4 (done) → B3 |
| Listing availability | `zl-inventory-api` → `zl-commerce` | `listing_availability(listing_ids)` returns `in_stock`, `low_stock`, `out_of_stock` or `unknown` per listing; a timeout means `unknown`, never an error. A4 serves it from today's stock (listing quantity, or the owner's inventory row and threshold) and the API adds it to listing reads; B3 replaces the body behind the same signature | B3 → A4 (A4 consumer done) |
| Inventory entry | `zl-dealer` → `zl-inventory-app` | the dashboard tile opens the `Inventory` root navigator; shown only to approved dealers | B4 |
| AI report | `zl-ai` → `zl-expert` | one `AiReport`: disease, confidence, symptoms, treatment, precautions, advisory, image | A6 |

## 6. Decisions

| # | Decision | Status |
|---|---|---|
| D1 | Shared features live in `common/<feature>`; no extra top-level folder | **Decided** 2026-09-26 |
| D2 | `src/` becomes `frontend/`; Expo project files (`package.json`, `app.config.ts`, `index.js`) stay at the root | **Decided** 2026-09-27 (maintainer) |
| D3 | One backend package, `backend/app/`, containing the SRDS module folders | **Decided** 2026-09-27 (maintainer) |
| D4 | Tests beside the code (frontend), mirrored per module (backend), pgTAP in `supabase/tests` | **Decided** 2026-09-27 (maintainer) |
| D5 | Order lifecycle `pending → confirmed → processing → ready → dispatched → completed`; stock leaves the IMS at dispatch | **Decided** 2026-10-05 (maintainer); built in A4 |
| D6 | A known stock shortage blocks dispatch | **Decided** 2026-10-05 (maintainer); built in A4 |
| D7 | Dispatch writes an outbox event; the IMS applies it idempotently; an IMS outage never blocks the marketplace | **Decided** 2026-10-05 (maintainer); outbox in A4, the IMS side in B3 |
| D8 | Dealer listings show availability from their linked IMS product | **Decided** 2026-10-05 (maintainer); the word from today's inventory in A4, from the IMS in B3 |
| D9 | Farmer→farmer and dealer→dealer buying allowed; nobody buys from themselves; experts and the admin do not buy | **Decided** 2026-10-05 (maintainer); built in A4 |
| D10 | Pending or rejected dealers and experts see only an Application Status screen; a rejected one can resubmit | **Decided** 2026-10-04 (maintainer) |
| D11 | AI report text comes from a curated, expert-reviewed disease knowledge base (no LLM) | Recommended |
| D12 | Conversations start only from a listing, an order or a consultation | Recommended |
| D13 | Model weights live in the private Supabase bucket `ml-models`, fetched by signed URL | **Done** 2026-09-26 |
| D14 | A2's design source is a new ZaraiLink design system built from the SRDS (§43–§44, the business rules and the status vocabulary); the earlier Cowork design system and prototype are not used | **Decided** 2026-09-28 (maintainer); design approved 2026-09-28; its look replaced by D15 |
| D15 | The design source is the Rate Board design system (https://claude.ai/artifact/TszKUgaoe99eChm1KYw5TD). Field, paper, board, chalk and ink; Barlow Semi Condensed for titles and figures, Atkinson Hyperlegible Next for text; crisp corners; the board green is the brand; ripples, no entrance animations. It replaces D14's visual design; the SRDS §44 role and module colours are unchanged | **Decided** 2026-11-08 (maintainer) |
| D16 | The disease scan offers only the crops the model knows (`backend/app/ai/checkpoints/class_names.json`); any other crop goes to an expert with the photo, and a photo predicted as another crop gets the advisory and the expert action, not a report (BR-13) | **Decided** 2026-11-08 (maintainer) |
| D17 | An admin role change is confirmed in a sheet that states its consequence (an approved dealer or expert returns to pending); the app does not offer making someone an admin | **Decided** 2026-11-08 (maintainer) |
| D18 | Anyone who installs the app may browse the marketplace, open listings and fill a cart without an account; checking out and messaging a seller ask for sign-in or registration, and the cart goes with the guest into that account. Only public reads are open (the API already served them without a token); every write still needs an account | **Decided** 2026-11-19 (maintainer); built the same day |
| D19 | The admin is the platform's one administrator, made by the system (the bootstrap runbook) with its details predefined: the admin changes only the password, has no profile editing, phone or address, no email change, no Delete account, and needs no second factor for any action. A unique index allows one admin; nobody is made an admin from the app or the API, and the admin's role and access are fixed. Two-step verification stays optional for farmers, buyers, dealers and experts (sign-in protection). The admin gets a side menu with every admin screen in dropdown groups (the bottom tabs stay), and option lists across the app open at the tapped field instead of from the bottom of the screen. Migration `20261120080000_sole_admin_no_mfa.sql`; it replaces P4's admin two-factor | **Decided** 2026-11-20 (maintainer); built the same day, in the working tree |
| D20 | ZaraiLink's brand is olive green (`#556B2F`) with earth brown (`#7B4B2A`) as its second colour, replacing D15's blackboard green; every app bar in every shell is olive with white title and icons. The price plate is gone everywhere: a price is earth-brown text with its unit. A guest has no bottom bar: the Market's app bar carries a profile button (top left, opening a welcome page with Sign up and Log in) and the cart. Sign-in and sign-up are a centred card with its shadow to the right and below. A person's name is letters (English or Urdu) with single spaces, any valid email is accepted, and the phone field refuses letters and digits past a complete number; each shows its error as it is typed. Listing pages link the seller's shop (their listings, rating and shop reviews). Buyers: Dashboard · Market · Cart · Orders · Profile, profile button top left, Messages and the bell top right, a wishlist kept on the phone; buyers no longer reach experts, and only a farmer may start a consultation (API `require_farmer`, migration `20261122080000_consultations_farmers_only.sql`). Farmers: larger tab bar (Home · Market · Orders · Plant doctor · Me) and picture tiles on Home. Admin: no bottom bar; profile button and bell in the app bar, a Menu bar under it opening the D19 menu as a dropdown; Analytics, AI activity and Disease knowledge leave the Overview for the menu; every Overview figure opens what it counts. Follow-up the same day: the guest market's bar says ZaraiLink, centred; signing in opens the dashboard (the guest's sign-in tab is named `SignIn`, so React Navigation no longer carries a focused `Profile` tab into the admin's or expert's shell); profile buttons and the buyer's Profile tab show the person's photo; dashboards are titled with the person's name; everyone, the admin included, changes their own photo from their Account (tap the photo, Edit photo, a prompt, then the system gallery), migration `20261122090000_admin_profile_photo.sql`. Second follow-up: the person's photo is on their home screen only, beside their name with their role beneath, and every other main screen shows only its page name; the Account carries photo, name and role in its bar, with no title, bell or menu (the admin gets Back to the Overview); dashboards drop greetings and status lines ("You're up to date") and keep the alerts; the body sits further from both bars; the inventory system gets its paper bar back, with the warehouse mark beside the business name and no "Inventory system" line; the dealer's home is their marketplace shop (alerts from the shop and the inventory system, the shop's figures and listings, one entry into the inventory system, where all stock work happens). Third follow-up: every bar has the home bar's compact height (no large title); the admin's Menu is a borderless button in the left corner under the Overview's bar, on the Overview only; every other admin area shows only its name and Back to the Overview. Fourth follow-up (dealer): the dealer's marketplace shell is drawn in the brand olive, not the dealer orange (the dealer role badge keeps its SRDS colour); the dealer's home shows only the shop's figures and best sellers, with no business name and no alerts; the bell counts the inventory system's stock alerts with the marketplace notifications, and the notification list shows them first; the inventory system opens from a warehouse button in the home's app bar and is drawn in earth brown throughout (new accent `inventory`). Fifth follow-up: the listing forms (farmer and dealer) and the inventory system's product and location forms are a centred card like sign-up (`FormCard`), with their buttons in the card; the listing form no longer asks which crops a product suits; the market has no category chips, only search and Filters, which open as a panel under the filter icon offering a category, a city and a price range taken live from the platform (`GET /api/v1/marketplace/listings/filter-options`: the cities of the listings for sale and their lowest and highest price); the buyer's shell is drawn in the brand olive, not blue, its dashboard keeps its figures (two tiles across) and drops the "find seeds" card; every role's last tab is Account with the same mark (the dealer's), never the person's photo; the development design catalogue is gone (button, route and screen); the farmer's Plant doctor tab is named AI; a listing may be saved with a quantity of 0, which `listing_availability` already reads as out of stock (a listing linked to an inventory product still takes its stock from the inventory); the expert's shell is drawn in the brand olive too, not the expert purple; the Edit profile form is a centred card | **Decided** 2026-11-22 (maintainer); built the same day, in the working tree. Both migrations were validated locally and pushed to the hosted project on 2026-11-22 (maintainer's OK) |
| D21 | Urdu localization (Plan C, [`plan-localization.md`](plan-localization.md)). Every role, the admin included (maintainer, 2026-11-25), switches language under Appearance in the Account tab, below Light / Dark / System (English / اردو). The first launch follows the phone's language; the choice is kept on the phone and in `profiles.preferred_language`, so emails and notifications follow it. In Urdu the whole layout is right-to-left, and switching restarts the app once. The Urdu typeface is Noto Nastaliq Urdu. Scope of translation: every screen farmers, buyers, dealers (the inventory system included) and experts see, database display names, notifications, emails and the AI report. The admin console is in scope too (maintainer, 2026-11-28: "also localize the admin"; the admin freeze is lifted for localization only): its screens and the server's display reads follow the admin's language, and the admin's edit forms for categories, units, required documents and disease knowledge are bilingual (English and Urdu side by side), with an Urdu review sign-off for disease advice (`POST /api/v1/admin/disease-knowledge/{class_label}/review-urdu`). Until Plan C is done, the choice shows only in a build with `EXPO_PUBLIC_URDU_PREVIEW=1` (rule 6). System options (units, categories, provinces, the country, crops, statuses) are stored as their English value or code and shown in the reader's language; text people type themselves is saved and shown exactly as typed, and the admin enters each reference name in both languages, currencies included (maintainer, 2026-11-29). Digits stay Western (`Rs 1,500`). Libraries: `i18next`, `react-i18next`, `expo-localization`. The rollback point is tag `v1.0.0` | **Decided** 2026-11-25 (maintainer); built locally C0–C3, the admin localization and the system-options follow-up (C1/C1b and `20261129100000` not pushed); behind `EXPO_PUBLIC_URDU_PREVIEW` |

D22–D28 (order lifecycle, payments and cart; **Decided** 2026-12-27, maintainer; built locally, not released) are
recorded with their phases O0–O6 in [`plan-orders.md`](plan-orders.md).

D29 (**Decided** 2026-12-27, maintainer; U1 to U8 built locally, U2 onward not yet tested, not released): the Rate Board visual rules of D15 and D20 are replaced by a new
direction for a modern shopping app, and the admin screens are unfrozen for that redesign. Theme-only styling,
accessibility, status vocabulary, role colours and business rules stay. Phases U0–U9: [`plan-ui.md`](plan-ui.md).

D30 (**Decided** 2026-12-28, maintainer): the dealer inventory becomes a multi-warehouse system (beyond SRDS §17) whose
navigation suits dealers who read little. Phases W1–W6: [`plan-warehouse.md`](plan-warehouse.md).

## 7. Outside services and gates

| Gate | Needed for | Status |
|---|---|---|
| G1 Email (SMTP) | Approval and rejection emails, email change, hosted sign-up | Brief exists; built against local Mailpit until provided |
| G3 Backups | Hosted database backups | Brief exists |
| G5 Error tracking | App and API crash visibility | Brief exists |
| G13 EAS | Store builds | Brief exists |
| Hosted migrations | Every phase that changes the database | Pushed only with the maintainer's approval in that moment |
| `MODEL_WEIGHTS_URL` | CI downloads the model | **Done** 2026-09-26: repository secret set; CI downloads and checks the model. Dependabot pull requests need the same value as a Dependabot secret |

## 8. Where each SRDS §53 rule is delivered

| Rules | Plan and phase |
|---|---|
| 1–9 roles, registration, documents, approval, email, log in again | A3 |
| 10 all main-platform functionality under admin moderation | A7 |
| 11–13 private IMS with its own dashboard and UI | B0, B4 |
| 14–16 dispatch sync, idempotent and auditable, manual movements | A4, B1–B3 |
| 17–20 who buys from whom, who messages whom | A4, A5 |
| 21–25 AI module, report, full report to the expert, expert assessment | A6 |
| 26–29, 33–34 modular layout, common, theme, controlled cross-module calls | A1, A2 |
| 30–32 Supabase for data and files, Git for code | A0 (model weights done), every phase |
| 35–37 no escrow, delivery charge line, no logistics | kept, re-tested in A4 |
| 38–39 AI and IMS failures isolated | A6, B3 |
| 40 server-side authorization | every phase, with two-user proofs |
