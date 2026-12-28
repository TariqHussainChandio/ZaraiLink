# Plan O: order lifecycle, payments and cart

Planned 2026-12-27. **O0 is done; O1 to O6 are built and tested on the local stack. Not committed and not on the hosted project.** The findings it answers come from reading the code; O0 confirms them
on the real stack before anything changes. The rules in [`AGENTS.md`](../AGENTS.md) apply to every phase. Plan of
record: [`plan.md`](plan.md).

## 1. Goal

An order can always be finished, whatever goes wrong, and each side can always see what happens next.

Unchanged: the delivery charge is its own line (BR-09); no riders, vehicles or warehouses (BR-10); no escrow, wallet
or held funds (BR-11); no card storage (BR-14); admin actions audited (BR-15); dealer stock figures private (SRDS
§15); stock leaves the inventory at dispatch, once (D5, SRDS §19-§21).

## 2. Decisions (maintainer, 2026-12-27)

| # | Decision |
|---|---|
| D22 | An online order reaches the seller only after its payment succeeds; an unpaid one expires quickly. Cash on delivery goes straight to the seller |
| D23 | The seller sets the delivery charge (one per seller, on their profile); checkout shows it, the buyer cannot edit it |
| D24 | A `delivered` step: the buyer confirms receipt, or the order completes by itself after a few days |
| D25 | Returns: a whole-order request with a reason, inside a time window; the seller decides; the admin settles disputes |
| D26 | Stock is reserved when the seller accepts, and released if the order ends before dispatch |
| D27 | One payment per seller's order |
| D28 | The cart is stored on the server for a signed-in user; a guest cart merges into it at sign-in |

**Time limits** (approved by the maintainer, 2026-12-27). The admin UI freeze of 2026-11-22 is lifted for order
screens only (same day):

| Setting | Value |
|---|---|
| Unpaid online order expires | 30 minutes |
| Seller must accept or reject | 48 hours (as today) |
| Delivered, then completed automatically | 3 days |
| Return or dispute window, from delivery | 7 days |
| Buyer may report "not received", from dispatch | 7 days |
| Wrong payment codes allowed | 5 |

## 3. Target lifecycle

```
online:  awaiting_payment ──paid──► pending
cash:                               pending

pending ─► confirmed ─► processing ─► ready ─► dispatched ─► delivered ─► completed
           (reserved)                          (stock out)

before dispatch ──► cancelled | rejected | expired
dispatched ───────► delivery_failed ──goods back──► returned ─► refunded
delivered/completed ─► return request ─► returned ─► refunded
dispatched/delivered/completed ─► disputed ─► admin: completed | returned | refunded
```

New statuses: `awaiting_payment`, `delivered`, `delivery_failed`, `returned`. `payment_failed` stays in the enum for
old rows and is no longer set: a failed attempt leaves the order waiting, so the buyer can try again.

| Status | Buyer | Seller | By itself |
|---|---|---|---|
| awaiting_payment | pay, change method, cancel | does not see it | expires |
| pending | cancel | accept, reject with reason | expires |
| confirmed | cancel with reason | start processing, cancel with reason | |
| processing, ready | | move forward, cancel with reason | |
| dispatched | confirm receipt; report not received | mark delivered (cash: collected or not), delivery failed | |
| delivered | confirm; request return; dispute | answer a return | completes, only if paid |
| completed | review; return or dispute inside the window | answer a return | |

The admin may cancel any order before dispatch, settles every dispute, and sees a list of overdue orders
(dispatched or delivered with nobody acting, or cash not recorded). One dispute per order, so it cannot loop.

## 4. Phases

Each phase ships database, API and app together and ends with its path run on the emulator against the real stack,
a two-user proof (allowed and refused), and sign-off by `zl-verifier`. Order of merge: `zl-db`, API lanes,
`zl-backend-core` (contract), app lanes. Every new string, notification and email is written in English and Urdu
(D21) in the phase that adds it, and every new status gets its `StatusBadge` entry and notification there.

### O0: Confirm and prepare (done 2026-12-27)

All 19 findings reproduced on the real stack: [`findings.md`](status/evidence/o0/findings.md). `pg_cron` runs locally
and is available on the hosted project. The reproductions are one script, not suite tests; each phase adds the real
tests with its fix.

### O1: Checkout that can be trusted (built locally 2026-12-27; [design](plan-orders-o1.md))

| Change | Lanes |
|---|---|
| One database function places all sellers' orders and items, or none; a retry with the same key returns the same orders | `zl-db`, `zl-commerce` |
| Quantity above 0, non-empty cart, listing active: refused with a clear message | `zl-commerce` |
| Delivery address, phone and optional note: asked at checkout, prefilled from the profile, copied onto the order, visible to buyer, seller and admin only | `zl-db`, `zl-commerce`, `zl-accounts` |
| Seller's delivery charge on the profile (default 0); the server applies it (D23) | `zl-db`, `zl-accounts`, `zl-commerce` |
| Order number (for example `ZL-000123`) and a copy of each item's name and unit; old rows backfilled | `zl-db`, `zl-commerce` |

**Exit:** a two-seller checkout with one bad line creates nothing; a repeated request creates no duplicate; the
seller reads the address and a third user cannot.

### O2: The complete status cycle (built locally 2026-12-27; [design](plan-orders-o2.md))

| Change | Lanes |
|---|---|
| Reservation: stock available to accept is stock minus quantities on confirmed, processing and ready orders, checked under a lock; the availability word uses the same figure (D26) | `zl-db`, `zl-inventory-api` |
| Seller can cancel processing and ready orders; cancel and reject carry a reason | `zl-db`, `zl-commerce` |
| `delivered`, buyer confirmation, automatic completion (D24) | `zl-db`, `zl-commerce` |
| Cash on delivery is recorded at delivery, never before dispatch; an unpaid order cannot complete | `zl-db`, `zl-commerce` |
| "Not received" dispute from dispatched; one dispute per order, with a window | `zl-db`, `zl-commerce`, `zl-admin` |
| Scheduled expiry and completion replace expiry-on-read; screens show the deadline | `zl-db`, `zl-commerce` |

**Exit:** every row of the table in section 3 (except payment and return actions) walked by the right user and
refused to the wrong one; two orders cannot both reserve the last unit; the jobs run with no one reading orders.

### O3: Payments (built locally 2026-12-27; [design](plan-orders-o3.md))

| Change | Lanes |
|---|---|
| `awaiting_payment`: hidden from the seller, expires, seller notified only once paid (D22) | `zl-db`, `zl-commerce`, `zl-comms` |
| Change method, including to cash on delivery, while unpaid | `zl-db`, `zl-commerce` |
| Code attempt limit and payment session expiry | `zl-db`, `zl-commerce` |
| Checkout with several sellers: one screen listing each payment as paid or still to pay (D27) | `zl-commerce` |

**Exit:** declined, abandoned, retried, switched and expired each proven with the simulated gateway. A real
gateway stays out of scope until you approve an Integration Brief.

### O4: Failed delivery, returns and refunds (built locally 2026-12-27; [design](plan-orders-o4.md))

| Change | Lanes |
|---|---|
| Delivery failed with a reason; the buyer can contest it | `zl-db`, `zl-commerce` |
| Return request: requested, approved or rejected, goods received (D25) | `zl-db`, `zl-commerce`, `zl-comms` |
| Goods back: seller says whether they can be resold; if so stock returns once, as a new inventory movement source `ZARAILINK_RETURN`, and reconciliation counts it | `zl-db`, `zl-inventory-api`, `zl-inventory-app` |
| Refund record for cash: seller states amount, method and reference; buyer confirms. Simulated online payments refund automatically | `zl-db`, `zl-commerce` |
| Admin settles a dispute with a reason and an audit row | `zl-db`, `zl-admin` |

**Exit:** a refused parcel and an approved return each end with correct stock and a refund record; the inventory
reconciliation identity still holds; a second "goods received" adds no stock.

### O5: Cart (built locally 2026-12-27; [design](plan-orders-o5.md))

| Change | Lanes |
|---|---|
| Server cart readable only by its owner; guest cart merges at sign-in (D28, D18) | `zl-db`, `zl-commerce` |
| Each line checked when the cart opens: price changed, not enough stock, no longer available; checkout blocked until fixed | `zl-commerce` |
| Quantity control has a minimum and a sensible maximum | `zl-commerce` |

The cart says "not enough stock", never how much is left, because dealer stock figures are private.

**Exit:** the same cart on two devices; a sold-out item flagged; another user cannot read the cart.

### O6: Finish and release (built locally 2026-12-27; [design](plan-orders-o6.md); not released)

- Receipt screen per order (number, lines, delivery charge, address, payment, refund). No PDF.
- Admin order screens show the new statuses, history, reasons and the overdue list.
- Full walk for farmer, buyer, dealer and admin, in English and Urdu, release build.
- Feature register, `docs/database`, CODE-MAP and the Field Manual updated.

**Exit:** `zl-verifier` signs off the whole cycle from a fresh database.

## 5. Side track H: the earlier suggestions

Independent of Plan O; any can run alongside it.

| # | Item | Note |
|---|---|---|
| H1 | Rate limit: a made-up token must not give a fresh limit on public routes | `zl-backend-core` |
| H2 | Reject oversized images instead of only warning | `zl-ai` |
| H3 | Fix or close the failing Dependabot pull requests | `zl-devops` |
| H4 | Database backups are not running | Needs your account and keys (gate G3) |
| H5 | Disease model: measure on real field photos; answer "not a leaf" | Needs licence-clear photos |
| H6 | Remove working-tree leftovers (`model_metadata.json` space, `docs/FUNCTION-INDEX.md`) | Your call |

The other earlier suggestions are inside Plan O: checkout (O1), validation (O1), delivery charge (O1), lazy expiry
(O2), and the stale feature register (O6, and in each phase).

## 6. Risks and approvals needed

- **Admin screens stay frozen** apart from order screens, which O2, O4 and O6 may change.
- **Installed v1.1.0 apps** show unknown statuses as plain words, but cannot check out once an address is required.
  The app and the API have to be released together.
- **Existing orders** keep their status. Old `dispatched` orders get the new actions; the windows count from the
  day the migration runs, so nothing completes or expires at once.
- **Hosted database:** every phase has migrations; each `db push` waits for your OK.
- **SRDS:** `delivered`, returns and reservation go beyond it. Add them to `srds.md` or note them as extensions in
  the traceability file.

## 7. Not in this plan

A real payment gateway, couriers or live tracking (BR-10), partial or per-item returns, coupons, taxes, PDF invoices,
a single payment across sellers.
