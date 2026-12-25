# common/payments (API)

Manual payments (cash on delivery, bank transfer): initiate, mark received or failed, and the transaction record. No escrow, wallet or held funds (BR-11).

- **Owner lane:** `zl-commerce` (docs/plan.md §3)
- **SRDS:** §26
- **Routes:** `/api/v1/payments` (see `backend/openapi.json`)
- **App side:** [`frontend/common/payments`](../../../../frontend/common/payments/README.md)
- **Uses:** tables `orders`, `payment_transactions`, `payments`
- **Tests:** `backend/tests/common/payments/`

## Public API

Other modules call only `service.py` and use only the models in `schemas.py`; the reality gate's `module-boundary` rule fails any other import. Service functions today: `initiate_payment`, `fetch_payment_by_id`, `fetch_payment_by_order_id`, `fetch_payment_transactions`, `mark_payment_received`, `mark_payment_failed`.

## Layers

`router.py` (HTTP and auth dependencies) → `service.py` (business rules) → `repository.py` (Supabase queries); `schemas.py` holds the request and response models that appear in the OpenAPI document.

## Simulated gateway (JazzCash, Easypaisa, card)

`gateways/sandbox.py` stands in for a payment provider: no merchant account, no outside call, no money moves (BR-11).
Payments with `provider = 'sandbox'` are settled only by the buyer through `POST /{id}/sandbox/{start,confirm,check}`,
which call the `service_role`-only database functions `start_sandbox_payment` and `settle_sandbox_payment`. A seller
cannot mark such a payment, and the database refuses `pending -> confirmed` until it is `successful`. Cancelling or
rejecting the order marks a successful payment `refunded` (a record, not a transfer). Only the last four digits and a
`TXN` reference are stored (BR-14). Off unless `PAYMENTS_MODE=sandbox`; routes answer 404 otherwise.

Simulated outcomes: OTP `123456`; wallet number ending `01` declines, `02` times out (stays `processing`, a re-check
after 8 s settles it); card `4000000000000002` declines, `4000000000009995` is insufficient funds. A real provider
replaces `gateways/sandbox.py` and adds a signed webhook; the schema does not change.
