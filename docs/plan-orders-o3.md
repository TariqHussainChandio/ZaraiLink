# Plan O3: payments (design)

Part of [plan-orders.md](plan-orders.md) (D22, D27). Payments stay the simulated gateway and cash on delivery; no money
is held (BR-11).

## Awaiting payment

- Checkout takes `payment_method`. With JazzCash, Easypaisa or card each order starts as `awaiting_payment`; with cash
  on delivery it starts as `pending`, as before.
- `orders.submitted_at` is when the seller received the order: at checkout for cash, at payment for an online order.
  Until it is set the order is the buyer's (and the admin's) alone: row-level security hides it from the seller, with
  its lines, history and payment, and the seller gets no notification.
- A successful payment moves the order to `pending`, stamps `submitted_at` and sends the seller "new order". The
  seller's 48 hours to accept count from there.
- Unpaid after 30 minutes: the `order-deadlines` job makes it `expired` and its open payment `cancelled`. No new payment
  or code is accepted past the 30 minutes, even before the job's next tick.
- The buyer may cancel it, without a reason.

## Changing method

`change_payment_method(order, method)`, buyer only, while nothing has been paid and the order is `awaiting_payment`,
`pending` or `confirmed`. The open payment is cancelled and a new one opened. Switching an `awaiting_payment` order to
cash on delivery sends it to the seller.

## One-time code

- Five wrong codes on one payment fail it (`too_many_attempts`), counted across resends. The buyer may open a new one.
- A code is good for 10 minutes. After that the buyer sends a new one.

## Several sellers

Each seller's order has its own payment (D27). After an online checkout the app shows one screen listing every order of
that checkout as **Paid** or **To pay**, with a Pay button per unpaid one; leaving it loses nothing, since each unpaid
order is also in the buyer's order list until it expires.

## Two users

| Allowed | Refused |
|---|---|
| Buyer sees and pays their awaiting order | Seller cannot read it, its lines, payment or history; gets no notification |
| Buyer switches method while unpaid | Seller or stranger switching it; switching after it is paid |
| Buyer enters the right code | Sixth try after five wrong codes; a code after 10 minutes; paying after 30 minutes |

## Changed after verification (2026-12-27)

- An online method can be chosen only while the order awaits payment or the seller's answer. After acceptance only cash
  can be chosen: switching then left an order that could never be paid or completed.
- A payment's provider follows from its method; the buyer cannot set it.
- Confirming receipt of an unpaid order closes any open online attempt and opens the cash record.
- Checkout refuses stock already held by accepted orders, for listings with and without inventory.
