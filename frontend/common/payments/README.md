# common/payments (app)

Payment method and manual payment status (cash on delivery, bank transfer). No escrow, wallet or held funds (BR-11).

- **Owner lane:** `zl-commerce` (docs/plan.md §3)
- **SRDS:** §26
- **API side:** [`backend/app/common/payments`](../../../backend/app/common/payments/README.md)

## Public API

Other modules import only what [`index.ts`](index.ts) exports; the reality gate's `module-boundary` rule fails a deep import. Today: `PaymentMethodOptions` (the radio group; bank transfer is shown disabled until sellers have account details), `usePaymentMethodName` (the method's name in the current language), `useInitiatePayment`, `useResolvePayment`, `fetchPaymentByOrderId`, `PaymentMethod`, `PaymentStatus`. A payment's status is shown with the shared `StatusBadge` (`kind="payment"`).

## Inside

`components/` · `hooks/` · `screens/` (3) · `services/` · `types/`. Tests sit beside the code they test.

## Simulated gateway screens

When the API has `PAYMENTS_MODE=sandbox` (the app asks `GET /api/v1/payments/methods`; no app setting) the method picker offers JazzCash, Easypaisa and card next to cash on delivery.
Flow: `PaymentGateway` (wallet number or card) -> `PaymentOtp` -> `PaymentProcessing` (polls while a payment is
`processing`, "Check again") -> `PaymentResult` (receipt with method, last four, reference and history; "Try again"
after a decline). Checkout opens the first gateway order's payment straight after placing it. The seller sees "Waiting
for payment" until the payment succeeds. The gateway is simulated by the API; see `backend/app/common/payments/README.md`.
