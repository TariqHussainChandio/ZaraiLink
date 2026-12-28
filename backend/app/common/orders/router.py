"""Order routes: checkout, list, read, status history and status changes."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query

from app.auth.dependencies import (
    AuthenticatedUser,
    require_admin,
    require_authenticated_user,
    require_marketplace_buyer,
)
from app.common import idempotency
from app.common.orders import service
from app.common.orders.schemas import (
    AdminCancelOrderRequest,
    CartLine,
    CartMergeRequest,
    CartQuantityRequest,
    CheckoutRequest,
    GoodsReceivedRequest,
    Order,
    OrderCounts,
    OrderStatusHistoryEntry,
    OrderWithItems,
    RecordRefundRequest,
    ReturnDecisionRequest,
    ReturnRequest,
    UpdateOrderStatusRequest,
)
from app.common.pagination import Page, paginate

router = APIRouter(prefix="/api/v1/orders", tags=["orders"])
# The admin's order actions (SRDS §14) sit under the admin prefix but stay in this module, which owns the order rules.
admin_router = APIRouter(prefix="/api/v1/admin/orders", tags=["orders"])
# The cart is where an order starts, so it lives with orders (D28).
cart_router = APIRouter(prefix="/api/v1/cart", tags=["cart"])


# Places orders from the cart, one per seller (safe to retry with an idempotency key).
@router.post("/checkout", response_model=list[Order])
async def checkout(
    request: CheckoutRequest,
    user: AuthenticatedUser = Depends(require_marketplace_buyer),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> list[dict]:
    claim = await idempotency.begin(user, idempotency_key, "orders.checkout", idempotency.fingerprint(request))
    if claim and claim.replay is not None:
        return claim.replay
    finished = False
    try:
        orders = await service.checkout(user, request, idempotency_key)
        if claim:
            await claim.complete(200, orders)
        finished = True
        return orders
    finally:
        # Any failure releases the key so the client's retry can run the work again.
        if claim and not finished:
            await claim.abandon()


# Lists the user's orders as buyer or as seller.
@router.get("", response_model=list[OrderWithItems])
async def list_orders(
    as_: Literal["buyer", "seller"] = Query(default="buyer", alias="as"),
    user: AuthenticatedUser = Depends(require_authenticated_user),
    page: Page = Depends(paginate),
) -> list[dict]:
    return page.finish(await service.fetch_orders_for_user(user, as_))


# How many orders are in each tab of the list; declared before /{order_id} so "counts" is not read as an id.
@router.get("/counts", response_model=OrderCounts)
async def count_orders(
    as_: Literal["buyer", "seller"] = Query(default="buyer", alias="as"),
    user: AuthenticatedUser = Depends(require_authenticated_user),
) -> dict:
    return await service.count_orders_by_tab(user, as_)


# Returns one order.
@router.get("/{order_id}", response_model=OrderWithItems)
async def get_order(order_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.fetch_order_by_id(user, order_id)


# Returns an order's status history.
@router.get("/{order_id}/status-history", response_model=list[OrderStatusHistoryEntry])
async def get_status_history(
    order_id: str, user: AuthenticatedUser = Depends(require_authenticated_user), page: Page = Depends(paginate)
) -> list[dict]:
    return page.finish(await service.fetch_order_status_history(user, order_id))


# Moves an order to a new status (accept, dispatch, deliver, confirm receipt, cancel and so on).
@router.patch("/{order_id}/status", status_code=204)
async def update_order_status(
    order_id: str, request: UpdateOrderStatusRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    location_id = str(request.location_id) if request.location_id else None
    await service.update_order_status(user, order_id, request.to, request.reason, request.cash_collected, location_id)


# The buyer asks to send a delivered order back.
@router.post("/{order_id}/return", status_code=204)
async def request_return(
    order_id: str, request: ReturnRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    await service.request_return(user, order_id, request.reason)


# The seller approves or refuses the return.
@router.patch("/{order_id}/return", status_code=204)
async def decide_return(
    order_id: str, request: ReturnDecisionRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    await service.decide_return(user, order_id, request.approve, request.reason)


# The seller has the goods back, after a failed delivery or an approved return.
@router.post("/{order_id}/goods-received", status_code=204)
async def receive_returned_goods(
    order_id: str, request: GoodsReceivedRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    await service.receive_returned_goods(user, order_id, request.resellable)


# The seller records money they paid back to the buyer directly (BR-11).
@router.post("/{order_id}/refund", status_code=204)
async def record_refund(
    order_id: str, request: RecordRefundRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    await service.record_refund(user, order_id, request.amount, request.method, request.reference)


# The buyer confirms the money arrived.
@router.patch("/{order_id}/refund", status_code=204)
async def confirm_refund(order_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.confirm_refund(user, order_id)


# An admin cancels an order before dispatch, with a reason (SRDS §14). No second factor (D19). No money moves through
# the platform (BR-11). Audited (BR-15).
# The admin's other order action, resolving a dispute, goes through PATCH /orders/{id}/status (see update_order_status).
@admin_router.post("/{order_id}/cancel", response_model=OrderWithItems)
async def cancel_order_as_admin(
    order_id: str, request: AdminCancelOrderRequest, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.cancel_order_as_admin(user, order_id, request.reason)


# The caller's cart, each line checked against the listing as it is now.
@cart_router.get("", response_model=list[CartLine])
async def get_cart(user: AuthenticatedUser = Depends(require_marketplace_buyer)) -> list[dict]:
    return await service.fetch_cart(user)


# Adds a line or changes its quantity.
@cart_router.put("/{listing_id}", status_code=204)
async def set_cart_line(
    listing_id: UUID, request: CartQuantityRequest, user: AuthenticatedUser = Depends(require_marketplace_buyer)
) -> None:
    await service.set_cart_line(user, str(listing_id), request.quantity, request.accept_price)


@cart_router.delete("/{listing_id}", status_code=204)
async def delete_cart_line(listing_id: UUID, user: AuthenticatedUser = Depends(require_marketplace_buyer)) -> None:
    await service.delete_cart_line(user, str(listing_id))


# The lines a guest picked before signing in.
@cart_router.post("/merge", response_model=list[CartLine])
async def merge_cart(
    request: CartMergeRequest, user: AuthenticatedUser = Depends(require_marketplace_buyer)
) -> list[dict]:
    return await service.merge_cart(user, [item.model_dump() for item in request.items])
