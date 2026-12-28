# Plan O, phase O2: the complete status cycle (design)

Design for O2 of [`plan-orders.md`](plan-orders.md). The maintainer asked on 2026-12-27 for the remaining phases to
be built one after another, so it was written and built without a separate approval step.

## 1. Who moves an order

| From | Buyer | Seller | System |
|---|---|---|---|
| pending | cancel (reason optional) | accept, reject (reason) | expires after 48 hours |
| confirmed | cancel (reason) | start processing, cancel (reason) | |
| processing, ready | | next step, cancel (reason) | |
| ready | | dispatch | |
| dispatched | confirm receipt; "not received" (reason, 7 days) | mark delivered, cash received or not | |
| delivered | confirm receipt; dispute (reason, 7 days) | record the cash | completes after 3 days if paid |
| completed | dispute (reason, 7 days from delivery) | record the cash (old orders) | |

One dispute per order (`disputed_at`). The admin still cancels before dispatch and settles disputes.
`payment_failed` and the seller's "not received" payment button are gone: a cash payment stays pending until the cash
arrives.

## 2. Database

- Enum value `delivered` (its own migration file: a new value cannot be used in the transaction that adds it).
- `orders`: `status_reason`, `dispatched_at`, `delivered_at`, `received_at`, `disputed_at`. Only triggers and the two
  functions write the dates. Existing dispatched and completed orders get the migration's time, so their windows
  start then.
- A direct status update can no longer reach `delivered` or `completed`. They go through `mark_delivered` (seller:
  status and cash together) and `confirm_receipt` (buyer: completes a paid order, otherwise marks it delivered).
  A delivered order the buyer has confirmed completes when its cash is recorded.
- Cash on delivery can be recorded only from `delivered` on.
- `run_order_deadlines()` every 5 minutes (pg_cron) expires and completes. Nothing expires on read any more.
- Computed fields `deadline_at` and `dispute_until`, so the app shows the dates the database enforces.
- Reservation (D26): `open_stock` = stock minus quantities on confirmed, processing and ready orders. Acceptance
  takes a per-seller advisory lock before reading it, so two orders cannot both get the last unit. Checkout and the
  availability word use the same figure. Dispatch still checks physical stock.

## 3. API and app

`PATCH /orders/{id}/status` keeps its shape and gains `cash_collected`; `reason` is accepted from a participant for
reject, cancel and dispute. `POST /payments/{id}/failed` is removed. The order screen shows the reason, the deadline
and the new actions, in English and Urdu.
