# ZaraiLink viva guide

How the whole project works, in the order an examiner tends to probe it. Pair it with:

| File | Use it for |
|---|---|
| [FUNCTION-INDEX.md](FUNCTION-INDEX.md) | Every backend function and every app export, with file and line, generated from the source. Look up any name here |
| [CODE-MAP.md](CODE-MAP.md) | Feature → screen → route → table |
| [database/schema.md](database/schema.md) | Every table, policy, function, trigger, bucket |
| [srds.md](srds.md) | The requirements; the business rules BR-xx are defined there |
| [status/feature-register.md](status/feature-register.md) | What is proven to work, and how |

Where this guide and an older doc disagree, the code wins. Two known cases: `architecture/authorization-model.md` still
names the early `inventory` / `inventory_transactions` tables (replaced by the `inventory_*` tables in October 2026), and
`architecture/backend-architecture.md` lists CORS methods without `PUT`.

## 1. The 60-second answer

ZaraiLink is an Android app for Pakistan's agriculture sector. Farmers sell produce, dealers sell inputs and run a private
stock system, buyers order with cash on delivery, experts answer consultations, and an admin approves dealers and experts
and moderates. A farmer can photograph a sick leaf; a MobileNetV2 model suggests a disease, and the result is always
advice that points to a human expert.

```
Android app (React Native + Expo)
   │  HTTPS + the user's Supabase JWT                 │ Supabase directly: sign-in, realtime, own uploads
   ▼                                                  ▼
FastAPI (Python 3.12)  ──── as the user, so RLS applies ───►  Supabase PostgreSQL (row-level security)
   │                                                          + Auth + Storage + Realtime
   └── MobileNetV2 (PyTorch, CPU), loaded once at start-up
```

**Why a backend at all, when Supabase can be called directly?** Row-level security can say *who may touch a row* but not
*what a multi-row operation means*: price an order from the listing and not from the client, split a cart into one order
per seller, move an order through a legal state machine, replay a retried checkout safely, run a model. Those live in
FastAPI. The two layers overlap on purpose (defence in depth, §5).

## 2. Directory map

```
App.tsx, index.js          App entry; providers and store wiring
app.config.ts              Every native Android setting (android/ is generated, never edited)
frontend/
  <module>/{screens,components,services,hooks,types,i18n}/   admin, farmer, dealer, buyer, expert, ai, inventory
  common/<feature>/        Shared features: auth, profile, marketplace, orders, payments, reviews, messaging,
                           notifications, consultations, analytics, reference-data; common/components = shared UI
  navigation/stacks/       RootNavigator picks the shell; one navigator per shell/tab
  state/                   Zustand stores (auth, cart, language, theme, network, wishlist, filters)
  services/api/            client.ts (the one HTTP pipeline), generated/ (OpenAPI client), idempotency.ts
  services/supabase/       client.ts (Supabase JS client, encrypted session)
  hooks/                   queryClient.ts, keys.ts (cache keys), invalidation.ts, realtime/, useLanguage.ts
  theme/                   Every colour, size and type style; nothing is hard-coded elsewhere
  config/                  env.ts (EXPO_PUBLIC_*), i18n
backend/app/
  main.py                  App creation, middleware, error handlers, health routes, lifespan
  api_router.py            Mounts every module's router
  auth/                    jwt_verifier.py (token check), dependencies.py (who is calling, role, approval)
  database/                supabase_client.py (the three client modes)
  middleware/              Request id, security headers, body-size cap, rate limit
  config/settings.py       Settings from backend/.env
  common/                  Shared core + shared features (orders, payments, marketplace, messaging, ...)
  admin/ dealer/ expert/ farmer/ ai/ inventory/     Role and domain modules
  <module>/{router,service,repository,schemas}.py
backend/tests/             Mirrors the modules; tests/integration/ runs against the real stack
supabase/
  migrations/              The schema, in date order (the record of what the database is)
  tests/database/          pgTAP: every policy proven as allowed and refused
  seed.sql                 Admin-curated reference data only (no dummy users)
scripts/                   check_reality.py (the "no stubs" gate), CI helpers, model download
docs/                      SRDS, plans, architecture, schema, status
```

The rule for every backend module, which you should be able to recite: **router** is HTTP only; **service** is business
rules and orchestration; **repository** is the only code that talks to the database; **schemas** are Pydantic request and
response contracts. A module reaches another only through its `service.py` / `schemas.py` (a CI rule, `module-boundary`,
enforces it).

## 3. One request, end to end (checkout)

Follow this once and most of the system is explained. `POST /api/v1/orders/checkout`:

1. **Screen** `frontend/common/orders/screens/CheckoutScreen.tsx` calls the hook `useCheckout`
   (`frontend/common/orders/hooks/orders.ts:94`), a React Query mutation.
2. **Service** `ordersService.checkout` (`.../services/ordersService.ts:16`) sends only `listing_id` and `quantity` per item
   plus the delivery charge per seller. **No price and no seller id**: the server derives both. It attaches an
   `Idempotency-Key` built from the cart (`services/api/idempotency.ts`).
3. **HTTP pipeline** `frontend/services/api/client.ts` (`performRequest`) attaches the session token, `Accept-Language`
   and an `X-Request-ID`; retries a GET (never a write) on network faults and 502/503/504 with jittered backoff; on a 401
   with code `token_invalid` it refreshes the session once and resends, then signs out if that fails.
4. **Middleware** (`backend/app/main.py`): request id → body-size cap (10 MB) → security headers → rate limit (200/min per
   caller; 10/min on `/disease/predict`) → CORS.
5. **Router** `common/orders/router.py:32` `checkout`. The dependency `require_marketplace_buyer` runs first (§4). Then
   `idempotency.begin()` claims the key by inserting a row; a repeat of the same request replays the stored response, a
   concurrent duplicate gets 409, the same key with a different body gets 422 (`common/idempotency.py`). Any failure
   `abandon()`s the key so the retry can run.
6. **Service** `common/orders/service.py:135` `checkout`:
   `_assert_available` re-reads every listing from the database and refuses inactive or short-stock items (422), so a stale
   or tampered cart cannot buy anything. Items linked to a dealer inventory product also check the inventory figure, with
   a 2-second deadline; if the inventory system cannot answer, checkout goes on and the database check at confirm/dispatch
   is the gate (SRDS §53.39: the inventory system must never break the marketplace).
   Then items are grouped **by each listing's real `owner_id`**, giving **one order per seller**. Subtotal is
   `listing.price × quantity` from the database. Delivery charge stays its own column (BR-09).
7. **Repository** `common/orders/repository.py` inserts the order and items **through the user's own token**, so RLS
   still applies. Database triggers then price the items, sum the subtotal (`sync_order_subtotal`), write the first history
   row (`record_order_history`) and notify the seller (`notify_new_order`).
8. The response goes back; the hook invalidates the order, marketplace and analytics caches.

### The order lifecycle

State machine in `ALLOWED_TRANSITIONS` (`common/orders/service.py:23`):

```
pending → confirmed | rejected | cancelled | payment_failed
confirmed → processing | cancelled | payment_failed
processing → ready → dispatched → completed → disputed → refunded | completed
expired   (system only: a pending order older than 48 h)
```

`update_order_status` (`service.py:212`) never trusts a client-stated "from": it re-reads the order, then checks, in order:
the caller is the buyer or seller (an admin only for a *disputed* order); the move exists; whose move it is
(`SELLER_ONLY_TARGETS`, `BUYER_ONLY_TARGETS`; only an admin resolves a dispute and must give a reason); then the database
update runs. Database triggers (`guard_orders_update`, `check_stock_on_confirm`, `apply_order_dispatch`) enforce the same
rules again. Stock shortage raises SQLSTATE `P0001`, which the service maps to a 422.

There is **no background scheduler**, so expiry is lazy: `_expire_stale_pending_orders` runs on every order read.

### Payments (BR-11: no escrow, no wallet)

`common/payments/service.py`. The buyer starts a payment with only `order_id` and `method`; the amount is
`order.total`, read server-side. Only the **seller** confirms (`mark_payment_received`) or fails it
(`mark_payment_failed`, which also moves the order to `payment_failed`). Money moves directly between buyer and seller;
ZaraiLink never holds it. Cash on delivery is decided by the seller. JazzCash, Easypaisa and card run through a
**simulated gateway** (`gateways/sandbox.py`): say plainly in the viva that no real provider or money is involved. The
buyer pays and confirms an OTP (`123456`); only the buyer can settle such a payment (database functions granted to
`service_role` only), the seller cannot mark it and cannot accept the order until it is paid, and a cancel or reject
records a refund (an outcome, not a transfer). Only the last four digits and a reference are kept. A real provider would
replace `gateways/sandbox.py` and add a signed webhook; the schema would not change.

## 4. Authentication and authorization

**Sign-up and sign-in** use Supabase Auth directly from the app (`frontend/common/auth/services/authService.ts`: `signUp`,
`signIn`, `verifySignupOtp`, `resetPassword`, `verifyRecoveryOtp`). Email verification and password reset use a code the
user types (OTP), not a deep link. The session is stored encrypted (`services/supabase/encryptedStorage.ts`, AES key in
the device's secure store) and uses PKCE.

**On the database side** the trigger `handle_new_user` (migration `20261012080000_applications.sql`) creates the
`profiles` row when an auth user appears. It accepts only `farmer/buyer/dealer/expert` from the sign-up metadata (anything
else becomes `buyer`, so nobody can self-register as admin), and sets `account_status` to `pending` for dealers and
experts, `approved` for the rest.

**Who is calling** (`backend/app/auth/`):

1. `get_bearer_token` reads `Authorization: Bearer …` or answers 401.
2. `jwt_verifier.verify_access_token` verifies the signature against Supabase's published keys (JWKS), the expiry and the
   audience. The algorithm comes from the matched key, never from the token (blocks `alg: none` and algorithm-confusion).
   30 seconds of clock leeway. A JWKS outage is a **503**, not a 401.
3. `_authenticate` then reads the caller's `role`, `is_suspended` and `account_status` **from the `profiles` table, using
   the caller's own token** (never from the request or the token claims), cached 10 s per user (`forget_profile` drops it
   after an admin decision).
4. Rejections: suspended → 403 `account_suspended`; dealer/expert not approved → 403 `account_not_approved`; an approved
   dealer/expert whose session predates the approval → 403 `sign_in_again` (SRDS §8: they must sign in afresh).
5. `require_role("farmer", …)` builds the per-route gate (`require_dealer`, `require_admin`, `require_marketplace_buyer`…).
   `require_*_any_status` variants exist only for what a pending dealer/expert needs: their own profile, their
   application, deleting their account.

**Three layers of defence** (so you can answer "what if the app is bypassed?"):

| Layer | What it does | Trusted as a boundary? |
|---|---|---|
| App (hidden buttons, role-based shells) | Convenience | No |
| FastAPI (`require_role`, ownership and state-machine checks in `service.py`) | Business rules | Yes |
| PostgreSQL RLS + guard triggers | Who can read or write which row; column-level rules | **Yes, the last line** |

Because repositories use the **user-scoped client**, a missed check in the service degrades to "RLS still refuses it". The
service-role client (bypasses RLS) is reserved for narrow cases, mainly `ai/repository.py`, where the owner check is done
in `ai/service.py` (`_assert_owner`, a 404 not a 403 so ids cannot be probed).

The app side of this: `frontend/state/authStore.ts` turns session + profile into one of `loading | unauthenticated |
authenticated | suspended | awaitingApproval | approvalGranted | passwordRecovery | secondFactor | accountUnavailable`, and
`navigation/stacks/RootNavigator.tsx` picks the shell from that status and the role. A guest can browse the market (D18);
an account is needed only to check out or message.

## 5. Database

46 tables. Groups (full detail in [database/schema.md](database/schema.md)):

| Group | Tables |
|---|---|
| Identity | `profiles` (role, status, suspension), `farmer_profiles`, `dealer_profiles`, `experts`, `*_documents`, `required_documents`, `expert_verifications`, `expert_specializations` |
| Marketplace | `listings`, `categories`, `units`, `crops`, `currencies`, `listing_views` |
| Orders | `orders`, `order_items`, `order_status_history`, `order_events` (the outbox), `payments`, `payment_transactions`, `reviews` |
| Farm | `farms`, `farm_crops` |
| Inventory (dealer only) | `inventory_products`, `_locations`, `_stock`, `_movements` (the ledger), `_suppliers`, `_purchases`, `_purchase_items`, `_alert_settings`, `_sync_log` |
| AI | `disease_cases`, `disease_predictions`, `disease_knowledge` |
| Communication | `conversations`, `messages`, `notifications`, `consultations`, `consultation_messages`, `consultation_assessments` |
| Governance | `audit_logs`, `audit_event_names`, `reports`, `idempotency_keys` |

Patterns to know:

- **Every table has RLS on, explicit `GRANT`s, indexes on policy and foreign-key columns, and policies written as
  `(select auth.uid())`** so the value is computed once per query, not per row.
- **`SECURITY DEFINER` functions** (helpers like `is_admin()`, `is_approved_dealer()`; workers like
  `inventory_apply_movement`) all `set search_path`, to block search-path hijacking.
- **Guard triggers** (`guard_orders_update`, `guard_profiles_role`, `guard_payments_*`…) enforce column-level rules RLS
  cannot express, e.g. only an admin may change `profiles.role`, a client may change nothing on an order but its status.
- **Notification triggers** (`notify_new_order`, `notify_order_status_changed`, `notify_new_message`…) write notifications
  inside the same transaction as the event.
- **Audit**: `audit_logs.action` has a foreign key to `audit_event_names`, so an unknown event name cannot be inserted;
  `common/audit_events.py` mirrors the list for type checking (BR-15).
- **Storage**: nine buckets. Public: `avatars`, `listing-images`. Private with owner/participant policies: disease images,
  dealer/expert documents, message and consultation attachments, inventory exports, and `ml-models` (the model weights are
  fetched from here by `scripts/fetch_model_weights.py`, never committed to git).
- **Migrations are the record**: validated on the local Docker stack first, pushed to the hosted project only with the
  maintainer's approval. `supabase/tests/database/*.sql` (pgTAP) prove each policy as allowed and rejected.

### The dealer inventory system (BR-03/04: private to its dealer)

`inventory_apply_movement` (migration `20261021080000_inventory_data_model.sql`) is the only way stock changes. It refuses
a quantity that is NaN, ≤ 0, over two decimals or too large; checks the product and location belong to the dealer; **locks
the stock row** (`for update`); computes before/after; refuses a result below zero (`P0001`); updates `inventory_stock`;
and appends an immutable row to `inventory_movements`. Stock is therefore always explainable as the sum of the ledger, which
`inventory_reconciliation()` proves per product.

**Marketplace → inventory sync.** When a seller moves an order `ready → dispatched`, the trigger `apply_order_dispatch`
(current version in `20261022090000_inventory_sync.sql`; the earlier one in `20261019080000` was replaced) runs in the same
transaction. Unlinked listings reduce their own quantity (sold at 0). For each order line it writes an `order_events` row (an
**outbox**, D7). Linked lines call `apply_dispatch_event`, which deducts from the dealer's default location through
`inventory_apply_movement` and logs the result in `inventory_sync_log`. If the inventory system cannot apply an event, it is
**logged and retried, never blocking the marketplace**; `POST /inventory/sync/retry` re-applies pending events, and a unique
ledger index on `order_item_id` makes a retry never deduct twice (`skipped_duplicate`).

## 6. The AI disease advisory

`backend/app/ai/`. Flow, farmer side:

1. App uploads the photo straight to the private `disease-images` bucket under its own `<user id>/` folder
   (`frontend/ai/services/diseaseService.ts: uploadDiseaseImage`).
2. `POST /disease/cases` (`ai/service.create_case`) refuses a path outside the caller's own folder, stores the case.
3. `POST /disease/predict` (`ai/service.predict`): the case must belong to the caller; the image is downloaded from storage
   (the server **never fetches a client-supplied URL**, which closed an SSRF hole); size ≤ 8 MB; the model runs in
   `asyncio.to_thread` so inference cannot stall other requests.
4. `ai/engine.py` `DiseaseClassifier`: MobileNetV2 with the classifier head replaced for the model's classes (38,
   PlantVillage), weights loaded with `weights_only=True`; the image is resized to 224×224, ImageNet-normalised, softmax
   gives the label and confidence. Pillow's pixel limit (40 M) blocks decompression bombs. Torch is imported lazily, so a
   missing model degrades to a clear **503 confined to this module**, never taking the marketplace down.
5. The label is looked up in `disease_knowledge` (crop, disease, symptoms, treatment, precautions, in English and Urdu). The
   prediction is stored, the case marked `predicted`, and `build_report` assembles the report.
6. **BR-13**: every report carries the disclaimer "AI suggestion, not a diagnosis, confirm with an expert", and an added
   note while its text is still `pending_review`. If the model reads the photo as a different crop than the farmer chose
   (D16), the response carries **no treatment** and sends them to an expert. The farmer can attach the case to a
   consultation; the expert reads the AI report next to the farmer's question, and the expert's own assessment is stored
   separately (`consultation_assessments`).

Know the weakness (it is in the code comments): the model cannot tell "not a plant leaf" from a real leaf, so a confident
label is not evidence of a diagnosis. That is why the design is advisory.

## 7. Consultations, messaging, notifications, admin

- **Consultations** (`common/consultations/service.py`): only farmers open them, only to a verified expert
  (`find_expert`). Transitions are `requested → accepted|rejected|cancelled`, `accepted → in_progress|cancelled`,
  `in_progress → resolved`, `resolved → closed`, and `TRANSITION_ACTOR` maps each to exactly one actor (the requester
  cannot accept their own consultation). A consultation may reference only the requester's own disease case.
- **Messaging**: a conversation starts from a listing, order or consultation (`conversation_context`), participants only.
  Chat and notifications update live through Supabase Realtime (`frontend/hooks/realtime/`).
- **Notifications**: created by database triggers, so they cannot be skipped by a code path.
- **Admin** (`admin/service.py`): approve or reject dealer/expert applications after reading documents
  (`decide_dealer_application`, SQL `decide_account_status`), suspend users, change roles, moderate listings, reviews,
  orders, messages, consultations, resolve reports, edit reference data and disease knowledge, read the audit log. Every
  write leaves an `audit_logs` row, written **by the database** in the same transaction, not by the app.

## 8. App internals

- **Data fetching**: services (`*Service.ts`) are thin wrappers over `apiFetch`; hooks (`hooks/*.ts`) wrap them in React
  Query; `hooks/keys.ts` holds cache keys and `hooks/invalidation.ts` what a write refreshes. The query cache is persisted
  (`PersistQueryClientProvider`) and wiped on sign-out.
- **Client state** (Zustand): `authStore`, `cartStore` (persisted, tied to its owner so the next account on the phone
  starts empty), `languageStore`, `themeStore`, `networkStore` (global offline flag), `wishlistStore`,
  `marketplaceStore` (filters), `checkoutIntentStore` (a guest's "go to checkout" survives sign-in).
- **Typed API**: `openapi-ts.config.ts` generates `services/api/generated/` from `backend/openapi.json`; `configureGeneratedClient`
  routes it through the same pipeline as `apiFetch`, so retries, auth and errors behave identically.
- **Design system**: `frontend/theme/` is the only place colours/sizes live (a lint rule, `raw-style`, rejects literals).
  Role colours come from `useRoleAccent()`; statuses render only through `StatusBadge`.
- **Urdu (D21)**: per-module `i18n/{en,ur}.json`, right-to-left layout with one restart, the app sends `Accept-Language`,
  the backend (`common/language.py`: `get_language`, `pick`) returns Urdu values where they exist, falling back to English.
- **Offline**: a remembered profile (`rememberedProfile.ts`) lets an approved account open its shell offline, but a 401/403
  never falls back to it.

## 9. Security measures to be ready to list

JWT verified locally with pinned algorithm and leeway · role/suspension/approval read from the database, never the request ·
RLS on every table, proven by pgTAP · `SECURITY DEFINER` with fixed `search_path` · server-side pricing and stock checks ·
idempotency keys with request hashing · no client-supplied URLs fetched (SSRF) · private buckets with owner-path policies ·
`weights_only` model load, image size/pixel limits · rate limiting (per-token hash or IP) · 10 MB body cap, security headers,
CORS allowlist with no credentials · RFC 9457 problem+json errors with no stack traces · admin docs hidden outside
development · secrets only in secret stores or git-ignored `.env` · CI: gitleaks, osv-scanner, Semgrep, CodeQL, pinned actions.

## 10. Quality gates (how "it works" is evidenced)

`npm run lint / typecheck / test` (Jest) · `cd backend && uv run pytest` (unit, plus real-stack integration tests, including
an authorization matrix that probes every route as each role and compares with `authorization_policy.json`) ·
`npx supabase test db` (pgTAP) · `python scripts/check_reality.py` (rejects stubs, suppressions, growing debt, cross-module
imports). Project rule: a task is done only when the real path ran on the emulator, real FastAPI and local Supabase.

## 11. Honest limitations (say them before the examiner finds them)

- The profile cache (10 s) and the rate limiter are **in-process**: correct for one backend instance; several instances
  would need a shared store. The database policies still apply every decision immediately.
- No scheduler: order expiry is applied lazily on read; consultation `expired` has no in-edge yet.
- Payments are manual (cash on delivery / bank transfer confirmed by the seller); no gateway, by design (BR-11).
- The disease model does not detect "not a leaf"; knowledge text starts `pending_review` until an agronomist reviews it.
- Android only; the app is a final-year project, not production-hardened (the README says so).
- Some architecture docs lag the code (see the top of this guide).

## 12. Likely questions, with the answers from this code

**Why FastAPI plus Supabase, not one or the other?** RLS cannot express multi-row business rules or run a model; FastAPI
cannot replace identity, realtime and storage. FastAPI calls the database *as the user*, so both layers check.

**How do you stop a user changing their own role to admin?** Three places: `handle_new_user` ignores any role but the four
public ones; the `guard_profiles_role` trigger lets only an admin change `profiles.role`; the API reads the role from the
database on every call, never from the token or request.

**How do you stop a tampered client buying at a lower price?** The request carries only listing id and quantity. The server
re-reads each listing and prices from `listing.price`; the seller comes from `listing.owner_id`.

**What if the user taps Pay twice, or the network drops after the server created the order?** The `Idempotency-Key`: the
second request replays the stored response (or gets 409 while the first is running). A key reused with a different body is
422. Writes are never auto-retried by the client; a manual retry is safe because of the key.

**What stops two dispatches overselling the same stock?** Row locks. Unlinked listings are locked `for update` in a fixed
order inside the trigger; dealer stock is locked in `inventory_apply_movement`; a result below zero raises `P0001`.

**What if the inventory system is down during an order?** The marketplace continues (SRDS §53.39). Checkout skips the
inventory pre-check after 2 s; confirm and dispatch re-check in the database; failed sync events are logged and retried
idempotently.

**Can a dealer see another dealer's stock?** No: policies scope by `dealer_id = auth.uid()` and an approved-dealer check;
admin has read oversight only, not write (BR-03/04). Tested in `supabase/tests/database`.

**Why is a 404 returned for someone else's disease case, not a 403?** So ids cannot be probed for existence.

**Why does an approved dealer have to sign in again?** SRDS §8. The token's authentication timestamp (`amr`) must be newer
than `account_status_changed_at`; otherwise 403 `sign_in_again`. A refresh keeps the old sign-in time, so only a real
sign-in clears it.

**Where is the audit trail and who writes it?** `audit_logs`, written by database triggers/functions in the same
transaction as the admin action (BR-15), with event names constrained by a foreign key.

**How does the AI avoid harming a farmer with a wrong answer?** Advisory wording on every report (BR-13), no treatment when
the crop looks wrong (D16), a visible low-confidence band, unreviewed-text note, and a route to an expert.

**How do you know the policies work?** pgTAP tests run as real database roles for allowed and refused cases; a mutation
script (`scripts/db/policy_mutation.py`) breaks each policy in turn to show a test notices; the API authorization matrix
does the same over HTTP.

**Why `async` handlers if the database client is synchronous?** It isn't any more: the project moved to the async Supabase
client (ADR 0001), and CPU-bound inference is pushed to a worker thread with `asyncio.to_thread`.

**Why Zustand and React Query both?** React Query owns server data (cache, refetch, invalidation); Zustand owns client-only
state (session, cart, language, filters).

## 13. Study order

1. Read §1–§4 of this guide, then open `backend/app/main.py`, `auth/dependencies.py`, `common/orders/service.py`.
2. Trace checkout (§3) in the code with the line references above.
3. Read the migrations `20261012080000_applications`, `20261019080000_order_dispatch`, `20261021080000_inventory_data_model`,
   `20261022090000_inventory_sync`.
4. Open `ai/service.py` (`predict`) and `ai/engine.py`.
5. Skim [FUNCTION-INDEX.md](FUNCTION-INDEX.md) module by module, picking the module you own most; for each file, be able to say
   what its router, service and repository do.
6. Run the app on the emulator and walk each role's screens once, so you can demo, not only explain.
