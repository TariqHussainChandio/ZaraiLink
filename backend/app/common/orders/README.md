# common/orders (API)

The server cart, checkout, orders, status changes and history, failed delivery, returns and refunds. The delivery charge is its own line (BR-09); there are no logistics entities (BR-10).

- **Owner lane:** `zl-commerce` (docs/plan.md §3)
- **SRDS:** §26–§29
- **Routes:** `/api/v1/orders`, `/api/v1/cart` (see `backend/openapi.json`); the admin's order list is in `admin`
- **App side:** [`frontend/common/orders`](../../../../frontend/common/orders/README.md)
- **Uses:** tables `cart_items`, `listings`, `order_items`, `order_refunds`, `order_returns`, `order_status_history`, `orders`; database functions `available_stock`, `mark_delivered`, `confirm_receipt`, `request_return`, `decide_return`, `receive_returned_goods`, `record_refund`, `confirm_refund`, `cart_lines`, `merge_cart`; the `order-deadlines` job (`run_order_deadlines`)
- **Tests:** `backend/tests/common/orders/`

## Public API

Other modules call only `service.py` and use only the models in `schemas.py`; the reality gate's `module-boundary` rule fails any other import. Service functions today: `checkout`, `fetch_orders_for_user`, `fetch_all_orders`, `fetch_order_by_id`, `fetch_order_status_history`, `update_order_status`, the return and refund steps, and the cart functions.

## Layers

`router.py` (HTTP and auth dependencies) → `service.py` (business rules) → `repository.py` (Supabase queries); `schemas.py` holds the request and response models that appear in the OpenAPI document.
