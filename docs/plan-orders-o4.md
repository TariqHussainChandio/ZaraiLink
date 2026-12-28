# Plan O4: failed delivery, returns and refunds

Part of [plan-orders.md](plan-orders.md). Migrations: `20261228120000_order_return_values.sql` (new enum values, on their
own because PostgreSQL cannot use a value in the transaction that adds it) and `20261228130000_order_returns.sql`.

## Order moves

| From | To | Who | Needs |
|---|---|---|---|
| `dispatched` | `delivery_failed` | seller | a reason |
| `delivery_failed` | `disputed` | buyer | a reason (the buyer contests it) |
| `delivery_failed` | `returned` | seller, "goods are back" | whether the goods can be sold again |
| `delivered`, `completed` | `returned` | seller, "goods are back" | an approved return |

A return is a separate record, not an order status: `requested → approved → received`, or `requested → rejected`.
The buyer may ask within 7 days of delivery, once, for the whole order. An open return stops the order completing by
itself; a refused one leaves 7 days to report a problem to the admin.

## Stock

`receive_returned_goods(order, resellable)` moves the order to `returned` in the same transaction, so goods are counted
back once. Resellable goods go back to the listing, or to the dealer's inventory location each line came from, as a
`ZARAILINK_RETURN` movement. A dispatch the inventory had not yet deducted is marked done so it is never deducted.
Damaged goods are not restocked. Reconciliation nets returns into marketplace sales.

## Money (BR-11: ZaraiLink holds nothing)

| Paid how | Refund |
|---|---|
| Sandbox gateway | the gateway marks the payment refunded when the order becomes `returned` |
| Cash or bank transfer received by the seller | the seller records it (`record_refund`), the buyer confirms (`confirm_refund`) |
| Cash never received | the pending payment is cancelled |

## API

| Route | Who |
|---|---|
| `POST /api/v1/orders/{id}/return` | buyer asks |
| `PATCH /api/v1/orders/{id}/return` | seller approves or refuses |
| `POST /api/v1/orders/{id}/goods-received` | seller |
| `POST /api/v1/orders/{id}/refund` | seller records |
| `PATCH /api/v1/orders/{id}/refund` | buyer confirms |

`delivery_failed` uses the existing status route. Every rule is held by the database functions; the API only maps
their refusals.

## Not covered

No partial returns, return courier or pickup (BR-10), or photos of damage.

## Changed after verification (2026-12-27)

- The admin can also settle a dispute as `returned`; the seller then confirms the goods once, which restocks them.
- No return without a delivery time, and no answer to a return once the order was settled.
- Restocking follows what was recorded at dispatch, not the listing's inventory link at the time of return.
