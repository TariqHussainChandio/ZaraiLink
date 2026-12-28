# O1 design: checkout that can be trusted

Designed 2026-12-27, approved the same day with both recommendations, **built on the local stack; nothing committed,
not on hosted** (section 8). Phase of [`plan-orders.md`](plan-orders.md);
fixes F01-F05 of [`findings.md`](status/evidence/o0/findings.md).

## 1. The idea

The database, not the API, makes a checkout safe. A signed-in user can insert orders through PostgREST without the API,
so every rule sits in a function or trigger that binds both routes.

## 2. Database (one migration, `zl-db`)

### New columns

| Table | Column | Rule |
|---|---|---|
| `profiles` | `delivery_charge numeric(12,2) not null default 0` | 0 to 100,000. The seller's one charge (D23) |
| `orders` | `order_number bigint not null`, unique, from a sequence | Set by the database; shown as `ZL-000123` |
| `orders` | `delivery_address`, `delivery_city`, `contact_phone`, `buyer_note` | Lengths 300, 80, 20, 500. Null on old rows |
| `orders` | `checkout_key text` | Unique with `buyer_id, seller_id` |
| `order_items` | `title text`, `unit text` | Copied from the listing by trigger, never taken from the client |

Backfill: numbers in `created_at` order; item names and units from listings that still exist. `profiles_public` gains
`delivery_charge`, because a buyer cannot read a seller's profile and the price is public anyway.

### One function places the whole checkout

`place_orders(p_items, p_details, p_checkout_key, p_expected_totals)`, **security invoker**, so row-level security and
the insert guards still apply.

1. If the key already has orders for this buyer, return them.
2. Group the lines by the listing's owner; insert each order and its items.
3. Compare each order's total with what the buyer saw. A different price or delivery charge raises, and **nothing** is
   created.
4. Return the orders.

One function call is one transaction, so any failure leaves nothing behind.

### Guards, for direct inserts too

| Rule | Where |
|---|---|
| Delivery charge is overwritten from the seller's profile | `guard_orders_insert` |
| Address, city and phone are required | `guard_orders_insert` |
| `order_number` is set by the database | `guard_orders_insert` |
| Items only in the transaction that created the order | `guard_order_items_insert` |
| An order with no items cannot be committed | new deferred constraint trigger |

Account deletion keeps order history, so it also clears address, phone and note on that buyer's finished orders.

## 3. API (`zl-commerce`, `zl-accounts`, then `zl-backend-core` for the contract)

`POST /api/v1/orders/checkout`:

```json
{
  "cart_items": [{ "listing_id": "…", "quantity": 2 }],
  "delivery_address": "…", "delivery_city": "…", "contact_phone": "…", "buyer_note": null,
  "expected_totals": { "<seller_id>": 1250 }
}
```

- 1 to 100 lines; quantity 1 to 100,000.
- `delivery_charge_by_seller` is removed.
- The `Idempotency-Key` is also stored as `checkout_key`, so a lost reply cannot duplicate orders.
- The early availability and stock check stays, with its IMS deadline and no stock figures in messages.

| Error | Status | Code |
|---|---|---|
| Listing gone | 422 | `listing_unavailable` |
| Not enough stock | 422 | `insufficient_stock` |
| Price or delivery charge changed | 409 | `checkout_changed` |
| Bad quantity, address or phone | 422 | `validation_failed` |

Orders return `order_number`, the delivery fields and each item's `title` and `unit`. A listing's owner returns
`delivery_charge`. Profile update accepts `delivery_charge`.

## 4. App

| Screen | Change |
|---|---|
| Checkout | Delivery details card, prefilled from the profile; delivery charge shown, not typed; on `checkout_changed`, reload and show the new totals |
| Edit profile (farmer, dealer) | Delivery charge field |
| Order detail, order list, admin order detail | Order number, delivery details, item names that survive a deleted listing |

New strings in English and Urdu.

## 5. Proof

- pgTAP: each guard, allowed and refused; a direct insert cannot set its own charge or leave an empty order; a third
  user reads no address.
- API on the real stack: two sellers with one bad line create nothing; the same key twice gives the same orders; a
  changed price answers 409.
- F01-F05 of the reproduction script now report `NOT REPRODUCED`. F01 and F02 check for the new names.
- Emulator: seller sets a charge, buyer checks out, seller reads the address.
- `zl-verifier` signs off.

Existing tests that check out need an address added; no assertion is weakened.

## 6. Release

The new database rules refuse the deployed API and the installed v1.1.0 app, which send no address. So the hosted
`db push`, the API deployment and the new APK happen together, on your OK. O1 is built and proven locally only.

## 7. Open questions

| # | Question | Recommendation |
|---|---|---|
| Q1 | May a buyer collect the goods instead of delivery? Today an empty charge means this | Yes: "I'll collect" needs no address and has no charge; phone still required. Adds `orders.fulfilment` |
| Q2 | Sellers who set no charge | Charge 0, shown as "Free delivery" |

## 8. As built (2026-12-27)

Differences from the design:

- `expected_totals` is optional in the API; the app always sends it.
- Checkout keeps "Place order" disabled until every seller's listing has loaded, so no unseen total is charged.
- Because an order must have items in the transaction that creates it, a bare order insert through PostgREST is now
  refused outright, and nothing can be added to a placed order.

Proof: the pgTAP file above, the real-stack API suite, `reproduce.py` with F01-F05 not reproduced
([output](status/evidence/o1/reproduce-output.txt)), and an emulator walk in English with the delivery screens checked
in Urdu. Found on the walk and left open: the Urdu place-order button draws only its first word.

### Independent verification (2026-12-27): verified with findings

Fixed afterwards:

- Address and phone survived account deletion on orders still open, and in stored checkout replies. A trigger on the
  deletion now clears finished orders and the replies; an order finishing later is cleared then.
- Any buyer could call `clear_my_delivery_details()` to erase where a delivered order went. The function is gone.
- Two cart lines for one listing were each checked against stock; they are now checked together.
- The database accepted blank-line addresses and any text as a phone; `expected_totals` of `NaN` answered 500; order
  numbers skipped every other value.

Left open:

- Stock is checked by the API only, so a direct `rpc/place_orders` call can ask for more than there is (O2 reserves
  stock in the database).
- A checkout key reused after its 24-hour claim expires returns the earlier orders without comparing the cart.
- The app's key covers `expected_totals`: if a reply is lost and a price changes before the retry, the retry is a new
  checkout. From reading the code, not reproduced.
- An account deletion racing an order that finishes at the same moment can leave the address on that order.
- A direct `rpc/place_orders` call accepts a non-breaking space as an address.

