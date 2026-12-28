# Plan O6: finish and release

Part of [plan-orders.md](plan-orders.md). No migration.

| Piece | What was built |
|---|---|
| Receipt | A screen per order, for its buyer and seller: number, date, parties, lines, delivery charge, total, delivery details, payment and refund. No PDF. It states that ZaraiLink holds no money (BR-11). Not shown while an online order is unpaid |
| Admin order screens | The new statuses in the filters and timeline, both reasons, the history, the return and refund read-only, and an **Overdue** filter |
| Overdue | An open order the deadline job never closes by itself (`confirmed`, `processing`, `ready`, `dispatched`, `delivered`, `delivery_failed`, `disputed`) that has not moved for 3 days: `GET /api/v1/admin/orders?overdue=true` |

## Release

Hosted database, API and app go out together: an installed v1.1.0 app cannot check out against the new API (an address
is required), and it shows new statuses as plain words.

1. `npx supabase db push` (seven order migrations, `20261227080000` onwards; needs the maintainer's OK). The order
   lifecycle migration enables `pg_cron`.
2. Deploy the API.
3. Build and publish the new APK.

## Left open

Found by the independent verification; none of them is fixed.

- Fixed 2026-12-27: delivery or the buyer's confirmation cancelled an old `bank_transfer` payment and opened a cash one, so
  the seller's record said cash. The transfer now stays awaited, unless the seller says they were paid in cash.
- Decided 2026-12-27: the cart says only "Quantity unavailable", with no stock figure shown or sent. A buyer who tries
  one quantity after another can still work out the stock (SRDS §15); the check is not limited.
- An admin can settle a dispute as `completed` on an order that was never paid; cash can then not be recorded.
- The overdue list shows stale dispatched orders the admin has no action for, and does not show an accepted return whose
  goods the seller never confirms.
- A suspended buyer's cancel answers 204 and changes nothing.
- A deleted account's still-valid token can write cart lines (checkout is refused).
- Cart changes made offline are lost if the app restarts before they are sent.
