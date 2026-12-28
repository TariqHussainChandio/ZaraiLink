"""Order service: checkout and order status rules."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser
from app.common.errors import AppHTTPException
from app.common.orders import repository as repo
from app.common.orders.schemas import CheckoutRequest
from app.common.payments import service as payments_service

# The status cycle (docs/plan-orders-o2.md); the database holds the same rules (guard_orders_update). `expired` is not
# a target anyone can ask for: the scheduled job writes it (run_order_deadlines).
ALLOWED_TRANSITIONS: dict[str, list[str]] = {
    # Paying is what moves it on (the database does that); the buyer can only give it up.
    "awaiting_payment": ["cancelled"],
    "pending": ["confirmed", "rejected", "cancelled"],
    "confirmed": ["processing", "cancelled"],
    "processing": ["ready", "cancelled"],
    # D5: stock leaves at dispatch, and nothing dispatched is cancelled.
    "ready": ["dispatched", "cancelled"],
    "dispatched": ["delivered", "completed", "delivery_failed", "disputed"],
    # `returned` is written when the seller has the goods back, not asked for as a status.
    "delivery_failed": ["disputed"],
    "delivered": ["completed", "disputed"],
    "completed": ["disputed"],
    "cancelled": [],
    "rejected": [],
    "payment_failed": [],
    "disputed": ["refunded", "completed", "returned"],
    "refunded": [],
    "expired": [],
    "returned": [],
}

# Who may ask for each status, so the rule holds for any client and not only for an app that hides the buttons. Both
# sides may cancel (the buyer only until the seller starts on it). A `disputed` order is the admin's alone. `delivered`
# is the seller handing over; `completed` is the buyer confirming receipt.
SELLER_ONLY_TARGETS = frozenset(
    {"confirmed", "rejected", "processing", "ready", "dispatched", "delivered", "delivery_failed"}
)
BUYER_ONLY_TARGETS = frozenset({"completed", "disputed"})
BUYER_CANCELLABLE_STATUSES = frozenset({"awaiting_payment", "pending", "confirmed"})

# The checkout's IMS stock read (D7): how long it may take before checkout goes on without it, and the faults it can
# have: the database refusing or timing out the call (PostgREST APIError), a dropped connection (httpx.HTTPError), our
# own deadline (TimeoutError), an unreadable body or a malformed row (ValueError, KeyError, TypeError). The service
# role has no statement timeout, so the deadline is kept here; a programming error still raises.
STOCK_READ_TIMEOUT_SECONDS = 2.0
STOCK_READ_FAULTS = (APIError, httpx.HTTPError, TimeoutError, KeyError, TypeError, ValueError)

logger = logging.getLogger(__name__)


async def _open_stock(listing_ids: list[str]) -> dict[str, float] | None:
    """What can still be accepted of each listing (stock less accepted orders), or None when it cannot be read.

    An IMS problem never breaks the marketplace (SRDS §53.39, D7): a refused, failed, malformed or slow read is logged
    and checkout goes on without the pre-check. The database is still the gate (D6): the seller's confirm
    (check_stock_on_confirm) and the dispatch (apply_order_dispatch) both refuse an order the stock cannot cover."""
    if not listing_ids:
        return None
    try:
        rows = await asyncio.wait_for(repo.get_available_stock(listing_ids), STOCK_READ_TIMEOUT_SECONDS)
        return {row["listing_id"]: row["available"] for row in rows}
    except STOCK_READ_FAULTS:
        logger.warning("IMS stock unavailable at checkout; leaving the stock check to confirm", exc_info=True)
        return None


async def _assert_available(access_token: str, cart_items: list[dict]) -> None:
    """
    Re-validates every cart item against the database just before the order is placed: the cart is kept on the phone and
    can go stale (stock bought by someone else, a listing hidden). The database refuses a missing listing again inside
    place_orders; the stock figures are checked here, where the IMS can be asked with a deadline.

    The listing read is the caller's own (row-level security decides what they may buy). Only listings linked to an
    IMS product (D8) need the IMS, so a farmer's listing never waits on, or fails with, the dealer inventory. Stock
    held by accepted orders is not offered again (D26), the same figure the availability word and the cart use. A
    refusal names the listing, never the figure (SRDS §15).
    """
    listing_ids = list({item["listing_id"] for item in cart_items})
    listings = await repo.fetch_listings_for_checkout(access_token, listing_ids)
    listings_by_id = {listing["id"]: listing for listing in listings}
    linked = [listing["id"] for listing in listings if listing.get("inventory_product_id")]
    linked_stock = await _open_stock(linked)
    # Read apart, so an IMS fault cannot cost a farmer's listing its check.
    own_stock = await _open_stock([listing["id"] for listing in listings if not listing.get("inventory_product_id")])

    # The same listing on two lines is one order line (place_orders adds them), so the stock check adds them too.
    wanted: dict[str, float] = {}
    for item in cart_items:
        wanted[item["listing_id"]] = wanted.get(item["listing_id"], 0) + item["quantity"]

    for listing_id, quantity in wanted.items():
        listing = listings_by_id.get(listing_id)
        if listing is None or listing["status"] != "active":
            raise AppHTTPException(422, f"Listing {listing_id} is no longer available.", "listing_unavailable")
        if listing.get("inventory_product_id"):
            if linked_stock is None:
                continue  # the IMS did not answer: confirm and dispatch decide (see _open_stock)
            available = linked_stock.get(listing["id"], 0)
        else:
            available = (own_stock or {}).get(listing_id, listing["quantity"])
        if quantity > available:
            raise AppHTTPException(422, f"Not enough stock for {listing['title']}.", "insufficient_stock")


async def checkout(user: AuthenticatedUser, request: CheckoutRequest, checkout_key: str | None = None) -> list[dict]:
    """Places one order per seller, all of them or none (place_orders).

    Prices and delivery charges are the sellers' own (BR-09, D23); the request carries only what the buyer saw, so a
    change since then is refused, not silently billed."""
    if checkout_key:
        # A repeat of a checkout that already went through gets its orders back, even if the stock has since gone.
        placed = await repo.fetch_orders_by_checkout_key(user.access_token, user.id, checkout_key)
        if placed:
            return placed

    if not set(request.payment_methods.values()) <= set(payments_service.offered_methods()):
        raise HTTPException(status_code=409, detail="This payment method is not available")

    items = [item.model_dump() for item in request.cart_items]
    await _assert_available(user.access_token, items)
    details = request.model_dump(
        include={"fulfilment", "delivery_address", "delivery_city", "contact_phone", "buyer_note", "payment_methods"}
    )
    expected = None
    if request.expected_totals is not None:
        expected = {seller: round(total, 2) for seller, total in request.expected_totals.items()}
    try:
        return await repo.place_orders(user.access_token, items, details, checkout_key, expected)
    except APIError as exc:
        # The function's own codes: a listing that went while we were checking, and a changed price or charge.
        if exc.code == "ZL001":
            raise AppHTTPException(422, "A listing is no longer available.", "listing_unavailable") from exc
        if exc.code == "ZL002":
            raise AppHTTPException(409, "A price or delivery charge changed.", "checkout_changed") from exc
        raise


# Lists the user's orders.
async def fetch_orders_for_user(user: AuthenticatedUser, as_: str) -> list[dict]:
    return await repo.fetch_orders_for_user(user.access_token, user.id, as_)


# The order list's tabs (the app's BUCKET_OF): Open is everything still moving, a dispute included; Cancelled is every
# way an order ended without goods changing hands.
ORDER_TABS: dict[str, tuple[str, ...]] = {
    "open": (
        "awaiting_payment",
        "pending",
        "confirmed",
        "processing",
        "ready",
        "dispatched",
        "delivered",
        "disputed",
        "delivery_failed",
    ),
    "completed": ("completed", "refunded"),
    "cancelled": ("returned", "cancelled", "rejected", "expired", "payment_failed"),
}


async def count_orders_by_tab(user: AuthenticatedUser, as_: str) -> dict[str, int]:
    counts = await asyncio.gather(
        *(repo.count_orders(user.access_token, user.id, as_, statuses) for statuses in ORDER_TABS.values())
    )
    return dict(zip(ORDER_TABS, counts, strict=True))


# Open orders the deadline job never closes by itself: after this long without a move, somebody should look.
OVERDUE_STATUSES = ("confirmed", "processing", "ready", "dispatched", "delivered", "delivery_failed", "disputed")
OVERDUE_AFTER = timedelta(days=3)


async def fetch_all_orders(user: AuthenticatedUser, status: str | None = None, overdue: bool = False) -> list[dict]:
    """Every order on the platform, for the admin console (row-level security admits only an admin). The status filter
    runs in the database, so the admin's Disputed view finds every disputed order, not only those on the first page."""
    stalled_since = (datetime.now(UTC) - OVERDUE_AFTER).isoformat() if overdue else None
    return await repo.fetch_all_orders(user.access_token, status, stalled_since, OVERDUE_STATUSES)


# Returns one order, or 404.
async def fetch_order_by_id(user: AuthenticatedUser, order_id: str) -> dict:
    order = await repo.fetch_order_by_id(user.access_token, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


# Returns an order's status history.
async def fetch_order_status_history(user: AuthenticatedUser, order_id: str) -> list[dict]:
    return await repo.fetch_order_status_history(user.access_token, order_id)


async def update_order_status(
    user: AuthenticatedUser,
    order_id: str,
    to: str,
    reason: str | None = None,
    cash_collected: bool | None = None,
    location_id: str | None = None,
) -> None:
    """
    Never trusts a client-supplied current status: the order is re-read first. Only its buyer or seller may move it,
    except that an admin settles a `disputed` order. The database enforces the same rules again (guard_orders_update,
    mark_delivered, confirm_receipt) as defense in depth.

    `reason` is what the other side is told: required to reject, to cancel (except a buyer withdrawing an order nobody
    has accepted) and to dispute; required from the admin settling a dispute, where it is stored as
    admin_action_reason and audited (BR-15). `cash_collected` belongs to `delivered` alone. Either one anywhere else is
    refused rather than dropped, so a client never believes something was recorded when it was not.
    """
    order = await repo.fetch_order_by_id(user.access_token, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    is_buyer = order["buyer_id"] == user.id
    is_seller = order["seller_id"] == user.id
    is_admin_resolving_dispute = user.role == "admin" and order["status"] == "disputed"
    if not is_buyer and not is_seller and not is_admin_resolving_dispute:
        raise HTTPException(status_code=403, detail="Not a participant in this order")

    from_status = order["status"]
    if to not in ALLOWED_TRANSITIONS.get(from_status, []):
        raise AppHTTPException(422, f'Cannot move an order from "{from_status}" to "{to}"', "invalid_transition")

    if from_status == "disputed":
        # Only the admin resolves a dispute; the seller closing a buyer's dispute themselves would defeat it.
        if user.role != "admin":
            raise HTTPException(status_code=403, detail="Only an admin can resolve a disputed order")
    elif to in SELLER_ONLY_TARGETS and not is_seller:
        raise HTTPException(status_code=403, detail="Only the seller can make this change to an order")
    elif to in BUYER_ONLY_TARGETS and not is_buyer:
        raise HTTPException(status_code=403, detail="Only the buyer can make this change to an order")
    elif to == "cancelled" and is_buyer and from_status not in BUYER_CANCELLABLE_STATUSES:
        raise HTTPException(status_code=403, detail="Only the seller can cancel an order that is being prepared")

    _check_extras(from_status, to, is_buyer, is_admin_resolving_dispute, reason, cash_collected)
    if location_id is not None:
        if to != "dispatched":
            raise AppHTTPException(422, "Only a dispatch leaves from a place.", "validation_failed")
        await _choose_dispatch_place(user, order_id, location_id)

    try:
        # Database triggers do the rest in the same statement: confirming reserves the stock, dispatching takes it and
        # writes the outbox events (D5-D7), and each move writes its history row. A shortage (P0001) fails the whole.
        if is_admin_resolving_dispute:
            await repo.update_order_status(user.access_token, order_id, to, admin_action_reason=reason)
        elif to == "delivered":
            await repo.mark_delivered(user.access_token, order_id, bool(cash_collected))
        elif to == "completed":
            await repo.confirm_receipt(user.access_token, order_id)
        else:
            await repo.update_order_status(user.access_token, order_id, to, status_reason=reason)
    except APIError as exc:
        if exc.code == "P0001":
            raise AppHTTPException(
                422, exc.message or "Not enough stock for this order.", "insufficient_stock"
            ) from exc
        # A rule the read above could not judge: a deadline passed, a second dispute, the order moved on meanwhile.
        if exc.code == "23514":
            raise AppHTTPException(422, exc.message or "This order cannot be changed.", "invalid_transition") from exc
        if exc.code == "42501":
            raise HTTPException(status_code=403, detail=exc.message or "Not allowed") from exc
        raise


async def _choose_dispatch_place(user: AuthenticatedUser, order_id: str, location_id: str) -> None:
    """Records where a dispatch leaves from. A refusal (not the seller's place) stops the dispatch; an inventory that
    cannot be reached does not: the order goes out and the default place is used when the inventory catches up (D7)."""
    try:
        await repo.set_dispatch_location(user.access_token, order_id, location_id)
    except APIError as exc:
        if exc.code in ("42501", "P0002"):
            raise HTTPException(status_code=403, detail=exc.message or "Not allowed") from exc
        logger.warning("IMS unavailable; dispatching order %s from the default place", order_id, exc_info=True)
    except httpx.HTTPError:
        logger.warning("IMS unavailable; dispatching order %s from the default place", order_id, exc_info=True)


# Refuses a missing reason or cash answer, and one given where it means nothing.
def _check_extras(
    from_status: str,
    to: str,
    is_buyer: bool,
    is_admin_resolving_dispute: bool,
    reason: str | None,
    cash_collected: bool | None,
) -> None:
    if to == "delivered" and cash_collected is None:
        raise AppHTTPException(422, "Say whether the cash was collected.", "validation_failed")
    if to != "delivered" and cash_collected is not None:
        raise AppHTTPException(422, "Only a delivery records the cash.", "validation_failed")

    if is_admin_resolving_dispute:
        if reason is None:
            raise AppHTTPException(422, "Settling a dispute needs a reason both parties can read.", "validation_failed")
        return
    withdrawing = to == "cancelled" and is_buyer and from_status == "pending"
    if to in ("rejected", "disputed", "cancelled", "delivery_failed"):
        if reason is None and not withdrawing:
            raise AppHTTPException(422, "Give a reason the other side can read.", "validation_failed")
    elif reason is not None:
        raise AppHTTPException(422, "This change takes no reason.", "validation_failed")


# The statuses an admin may cancel from (guard_orders_update, 20261023080000_admin_moderation.sql). Dispatched and
# completed orders are not cancelled: the goods have left the seller (D5).
ADMIN_CANCELLABLE_STATUSES = frozenset({"awaiting_payment", "pending", "confirmed", "processing", "ready"})


async def cancel_order_as_admin(user: AuthenticatedUser, order_id: str, reason: str) -> dict:
    """
    SRDS §14: an admin may cancel an order before dispatch, always with a reason the buyer and seller can read. No money
    moves (BR-11: the platform holds no funds, so it pays nothing back; any money already paid is settled between buyer
    and seller). The status is checked first so a dispatched order gets a clear 422 instead of the empty update the row
    policy would give (it hides such an order from the admin's write); the database checks the same rules again.
    BR-15: the database audits it with the status before and after.
    """
    order = await repo.fetch_order_by_id(user.access_token, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    from_status = order["status"]
    if from_status not in ADMIN_CANCELLABLE_STATUSES:
        raise AppHTTPException(422, f'Cannot move an order from "{from_status}" to "cancelled"', "invalid_transition")

    try:
        updated = await repo.cancel_order_as_admin(user.access_token, order_id, reason)
    except APIError as exc:
        if exc.code == "23514":
            raise AppHTTPException(422, exc.message or "This order cannot be cancelled.", "invalid_transition") from exc
        if exc.code == "42501":
            raise HTTPException(status_code=403, detail="Only an admin can cancel this order") from exc
        raise

    # The audit row is written atomically by the database (20261023080000).
    return await repo.fetch_order_by_id(user.access_token, order_id) or updated


async def _run_order_function(user: AuthenticatedUser, order_id: str, name: str, params: dict) -> None:
    """Returns and refunds are decided by the database functions (who, when, how much); this turns a refusal into the
    API's answer. The order is read first, so an order the caller cannot see is a 404."""
    await fetch_order_by_id(user, order_id)
    try:
        await repo.call_order_function(user.access_token, name, {"p_order_id": order_id, **params})
    except APIError as exc:
        if exc.code in ("23514", "23505"):
            raise AppHTTPException(422, exc.message or "This order cannot be changed.", "invalid_transition") from exc
        if exc.code == "42501":
            raise HTTPException(status_code=403, detail=exc.message or "Not allowed") from exc
        raise


async def request_return(user: AuthenticatedUser, order_id: str, reason: str) -> None:
    await _run_order_function(user, order_id, "request_return", {"p_reason": reason})


async def decide_return(user: AuthenticatedUser, order_id: str, approve: bool, reason: str | None) -> None:
    await _run_order_function(user, order_id, "decide_return", {"p_approve": approve, "p_reason": reason})


async def receive_returned_goods(user: AuthenticatedUser, order_id: str, resellable: bool) -> None:
    await _run_order_function(user, order_id, "receive_returned_goods", {"p_resellable": resellable})


async def record_refund(
    user: AuthenticatedUser, order_id: str, amount: float, method: str, reference: str | None
) -> None:
    params = {"p_amount": round(amount, 2), "p_method": method, "p_reference": reference}
    await _run_order_function(user, order_id, "record_refund", params)


async def confirm_refund(user: AuthenticatedUser, order_id: str) -> None:
    await _run_order_function(user, order_id, "confirm_refund", {})


async def fetch_cart(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_cart(user.access_token)


async def set_cart_line(user: AuthenticatedUser, listing_id: str, quantity: int, accept_price: bool) -> None:
    try:
        await repo.set_cart_line(user.access_token, user.id, listing_id, quantity, accept_price)
    except APIError as exc:
        # Row-level security: the listing is hidden, gone or the caller's own.
        if exc.code in ("42501", "23503", "22P02"):
            raise AppHTTPException(422, "This listing is no longer available.", "listing_unavailable") from exc
        if exc.code == "23514":
            raise AppHTTPException(422, exc.message or "The cart cannot take this.", "validation_failed") from exc
        raise


async def delete_cart_line(user: AuthenticatedUser, listing_id: str) -> None:
    await repo.delete_cart_line(user.access_token, user.id, listing_id)


async def merge_cart(user: AuthenticatedUser, items: list[dict]) -> list[dict]:
    """A guest's lines join the account's cart (D18); returns the whole cart."""
    if items:
        await repo.merge_cart(user.access_token, items)
    return await repo.fetch_cart(user.access_token)
