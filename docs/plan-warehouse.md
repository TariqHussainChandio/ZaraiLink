# Plan W: multi-warehouse inventory with navigation for dealers who read little (D30)

> Part of the plan of record ([`plan.md`](plan.md)); builds on [`plan-inventory.md`](plan-inventory.md) (B0–B5).
> Screen designs: https://claude.ai/artifact/1RkgqtTmaJL4evtwyimHYe (private to the maintainer). Saved 2026-12-28.
> D30 extends SRDS §17 ("Storage Locations") to a multi-warehouse system. Every phase: database, API, generated
> client, app; English and Urdu; two-dealer proof; local migrations only until the maintainer approves a push.

## Navigation rules (apply to every phase)

- Four tabs: **Home, Stock, History, More**.
- Buttons say what happened: **I sold, Goods came, Move goods, Count goods**.
- Picture, colour and word together. One question per screen, large numbers, quick amounts.
- Every save is read back in a sentence and can be undone.
- Warehouse controls appear only for a dealer with a second warehouse.

## Phases

| Phase | What the dealer gets | Changes underneath | Done when |
|---|---|---|---|
| W1 Simple navigation | The rules above; Home with four buttons; goods by picture; two-step entry; history in sentences | App; `undo_movement` (a reversing ledger row, 24 hours, hand entries and transfers only) | 3–5 real dealers record a sale and find what is running low without help |
| W2 Correct what exists | One warehouse choice on every tab; alerts over all warehouses that offer a transfer; a stocked warehouse cannot be closed; no sum of unlike units; average cost; Pakistan days | Database functions and API filters | Every figure follows the warehouse choice; a 2 am sale reports on that day |
| W3 Real warehouses | All-warehouses view, warehouse pages, minimum per warehouse, stock grid | Columns on `inventory_locations`; `inventory_reorder_rules`; grouped SQL | Grid totals equal the ledger |
| W4 Movement control | Transfers sent then received with shortages, stock counts, reservations, warehouse chosen at dispatch (replaces D8) | Transfer and count tables; dispatch carries the warehouse | On hand plus in transit reconciles; dispatch works with the inventory down |
| W5 Batches and buying | Lot and expiry, first-expiry-first-out, part receipts, supplier returns | `inventory_batches` | An expired lot cannot be sold |
| W6 Optional (not wanted for now) | Barcode, staff logins, racks, forecasting, web | Staff logins need their own security design | Set aside by the maintainer, 2026-12-28 |

## Open decisions (before W2–W4)

1. Ship from a warehouse other than the default? Recommended: yes, chosen at dispatch.
2. Reserve stock when an order is confirmed? Recommended: shown to the dealer only, never blocks checkout.
3. Phone only, or also a web screen? Recommended: phone only.

## W1 status

Recorded in [`status/feature-register.md`](status/feature-register.md). Not in W1: uploading a product photo (goods
are told apart by a coloured picture tile).

## W2–W5 status (2026-12-28)

Built and proven on the local stack only; each phase has its row in [`status/feature-register.md`](status/feature-register.md).
The three open decisions above were built as recommended. Not done: an independent verifier's sign-off, the W1 exit test
with real dealers, a native reader's check of the new Urdu text, and the push of the migrations to the hosted project.
W6 is set aside (maintainer, 2026-12-28): nothing from it is to be built for now, and each dealer business keeps one
login, the approved dealer's own, with no staff accounts.
