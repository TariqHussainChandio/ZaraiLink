# Plan O5: the cart on the server

Part of [plan-orders.md](plan-orders.md). Migration: `20261228140000_cart.sql`. Decision D28.

## How it works

The phone's cart (Zustand) stays what the screens read and write, so a guest and an offline buyer still have one (D18).
While a buyer is signed in, `frontend/common/orders/cartSync.ts` sends each change to the server and brings the
server's cart down, so another phone shows the same lines. A guest's lines (and an owned cart from before this change)
are merged once at sign-in; the larger quantity wins, so a repeat changes nothing. Ordering a line removes it, in the
checkout's own transaction.

## Checking a line

`cart_lines()` returns each line with at most one problem: `unavailable`, `not_enough` or `price_changed`. It says a
word, never the stock figure (SRDS §15). The price the buyer last saw is written by the database; accepting a new price
stamps the current one. The cart screen holds checkout while any line has a problem; checkout itself still refuses
what cannot be sold, so a check that could not run costs nothing.

## API

| Route | Does |
|---|---|
| `GET /api/v1/cart` | the lines and their problems |
| `PUT /api/v1/cart/{listing_id}` | add or change a line; `accept_price` accepts a new price |
| `DELETE /api/v1/cart/{listing_id}` | remove it |
| `POST /api/v1/cart/merge` | a guest's lines join the account |

Farmers, buyers and dealers only (D9). Row-level security keeps a cart to its owner.

## Limits

100 lines, 100,000 units a line (the checkout's own limits). A listing its owner deletes disappears from carts.
