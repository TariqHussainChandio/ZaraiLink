"""Payment service: start, confirm and fail payments (no escrow or wallet, BR-11)."""

import logging
from datetime import UTC, datetime

from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser
from app.common.orders import service as orders_service
from app.common.payments import repository as repo
from app.common.payments.gateways import sandbox
from app.common.payments.schemas import GATEWAY_METHODS, SandboxStartRequest
from app.config.settings import get_settings

logger = logging.getLogger(__name__)

# A payment can only be decided while it is still open, and an order can only be paid while it can still be fulfilled.
OPEN_PAYMENT_STATUSES = ("pending", "processing")
PAYABLE_ORDER_STATUSES = ("pending", "confirmed")
DEAD_ORDER_STATUSES = ("cancelled", "rejected", "expired")


def _assert_seller(user: AuthenticatedUser, order: dict | None) -> dict:
    """Returns the order it just authorised, so callers use the narrowed (non-None) value.

    Sellers only. An admin used to pass here, but an admin cannot make the order move that a failed payment causes
    (only disputes are theirs to resolve), so the payment was written and the request then failed half way, with no
    audit row (BR-15). An admin has no payment action of their own.
    """
    if order is None or order["seller_id"] != user.id:
        raise HTTPException(status_code=403, detail="Not the seller for this order")
    return order


# Refuses a change when the payment or its order is already settled.
def _assert_payment_open(payment: dict, order: dict) -> None:
    if payment["status"] not in OPEN_PAYMENT_STATUSES:
        raise HTTPException(status_code=409, detail=f"This payment is already {payment['status']}")
    # An order that was cancelled, rejected or expired has nothing left to pay for (the database refuses it too).
    if order["status"] in DEAD_ORDER_STATUSES:
        raise HTTPException(status_code=409, detail=f"A payment on a {order['status']} order cannot be decided")


# A payment made through the gateway is settled by the gateway, never by the seller (the database refuses it too).
def _assert_not_gateway_payment(payment: dict) -> None:
    if payment.get("provider") == "sandbox":
        raise HTTPException(status_code=409, detail="This payment is settled by the payment gateway, not by the seller")


def offered_methods() -> list[str]:
    """Cash on delivery always; JazzCash, Easypaisa and card only while the simulated gateway is switched on."""
    if get_settings().payments_mode == "sandbox":
        return ["cod", "jazzcash", "easypaisa", "card"]
    return ["cod"]


async def initiate_payment(user: AuthenticatedUser, order_id: str, method: str) -> dict:
    """
    The client supplies only `order_id` and `method` — never an amount. The payable amount is
    always `order.total` (product_subtotal + delivery_charge, a generated column), read
    server-side. The original RLS insert policy (`payments_insert_buyer`) only checked
    `buyer_id = auth.uid()`, not that `order_id` actually belonged to that buyer or that any
    client-supplied amount matched the order — both gaps are closed here.
    """
    order = await repo.get_order_for_payment(user.access_token, order_id)
    if order is None or order["buyer_id"] != user.id:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["status"] not in PAYABLE_ORDER_STATUSES:
        raise HTTPException(status_code=409, detail=f"An order that is {order['status']} cannot be paid")
    if method in GATEWAY_METHODS and get_settings().payments_mode != "sandbox":
        raise HTTPException(status_code=409, detail="This payment method is not available")

    return await repo.insert_payment(user.access_token, order_id, user.id, order["total"], method)


# Returns one payment, or 404.
async def fetch_payment_by_id(user: AuthenticatedUser, payment_id: str) -> dict:
    payment = await repo.fetch_payment_by_id(user.access_token, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    return payment


# Returns the payment of an order, or None.
async def fetch_payment_by_order_id(user: AuthenticatedUser, order_id: str) -> dict | None:
    return await repo.fetch_payment_by_order_id(user.access_token, order_id)


# Lists the transaction events of a payment.
async def fetch_payment_transactions(user: AuthenticatedUser, payment_id: str) -> list[dict]:
    return await repo.fetch_payment_transactions(user.access_token, payment_id)


# Marks a payment as received after checking it is still open.
async def mark_payment_received(user: AuthenticatedUser, payment_id: str) -> dict:
    payment = await repo.fetch_payment_by_id(user.access_token, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    order = await repo.get_order_for_payment(user.access_token, payment["order_id"])
    order = _assert_seller(user, order)
    _assert_not_gateway_payment(payment)
    _assert_payment_open(payment, order)

    # The payment event (`manual_confirmation`) is written by a database trigger from this status change.
    return await repo.update_payment_status(user.access_token, payment_id, "successful")


async def mark_payment_failed(user: AuthenticatedUser, payment_id: str, reason: str | None) -> dict:
    """
    Mirrors the frontend's original cross-domain behavior: if the order hasn't moved past
    `confirmed` yet, a payment failure also auto-transitions it to `payment_failed`. Calls
    `orders_service.update_order_status` directly (in-process — one FastAPI monolith, rule 32),
    which re-derives the order's real current status and re-checks the transition itself rather
    than this layer assuming it's still valid.

    This is a genuine read-then-write dependency chain (fetch payment -> fetch order -> update
    payment -> conditionally transition the order) — left fully sequential, not a candidate for
    concurrency the way _assert_available's two independent reads were.
    """
    payment = await repo.fetch_payment_by_id(user.access_token, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    order = await repo.get_order_for_payment(user.access_token, payment["order_id"])
    order = _assert_seller(user, order)
    _assert_not_gateway_payment(payment)
    _assert_payment_open(payment, order)

    # The payment event (`manual_failure`) is written by a database trigger from this status change. The free-text
    # `reason` in the request is not stored in the database any more (the app never sends one); it goes to the log.
    if reason:
        logger.info("payment %s marked failed by seller: %s", payment_id, reason)
    updated = await repo.update_payment_status(user.access_token, payment_id, "failed")

    if order["status"] in ("pending", "confirmed"):
        await orders_service.update_order_status(user, order["id"], "payment_failed")

    return updated


# ── the payment gateway (wallets and card): start, confirm with the one-time code, check again ─────────────────
# The buyer drives these three steps; the seller only sees the result. The gateway functions in the database are granted
# to the backend alone, so every check that the caller is this payment's buyer is made here first.


# The three steps answer 404 unless the gateway is switched on (PAYMENTS_MODE).
def _require_gateway() -> None:
    if get_settings().payments_mode != "sandbox":
        raise HTTPException(status_code=404, detail="Not found")


# Turns the database's refusal of a gateway call into the HTTP answer the app understands; anything else is a fault.
def _gateway_refusal(exc: APIError) -> HTTPException:
    status = {"42501": 403, "P0002": 404, "23514": 409, "22023": 422}.get(exc.code or "")
    if status is None:
        raise exc
    return HTTPException(status_code=status, detail=exc.message)


# The payment of this signed-in buyer, made through the gateway (a seller or a stranger gets a 404).
async def _own_gateway_payment(user: AuthenticatedUser, payment_id: str) -> dict:
    _require_gateway()
    payment = await repo.fetch_payment_by_id(user.access_token, payment_id)
    if payment is None or payment["buyer_id"] != user.id:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment["provider"] != "sandbox":
        raise HTTPException(status_code=409, detail="This payment is not made through the payment gateway")
    return payment


async def sandbox_start(user: AuthenticatedUser, payment_id: str, request: SandboxStartRequest) -> dict:
    """First step: the buyer enters the wallet number or the card. The gateway validates it, keeps only the channel, the
    last four digits and the outcome it will give (BR-14), and the payment moves to processing."""
    payment = await _own_gateway_payment(user, payment_id)
    if payment["status"] not in OPEN_PAYMENT_STATUSES:
        raise HTTPException(status_code=409, detail=f"This payment is already {payment['status']}")
    try:
        challenge = sandbox.begin(
            payment["method"],
            mobile=request.mobile,
            card_number=request.card_number,
            expiry=request.expiry,
            cvc=request.cvc,
        )
    except sandbox.GatewayInputError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        await repo.start_sandbox_payment(payment_id, user.id, challenge.channel, challenge.last4, challenge.scenario)
    except APIError as exc:
        raise _gateway_refusal(exc) from exc
    return {
        "payment": await repo.fetch_payment_by_id(user.access_token, payment_id),
        "sent_to": f"•••• {challenge.last4}",
        "otp_hint": sandbox.OTP,
    }


# The newest event of a type, unless a newer `sandbox_authorised` came after it (a re-entered number starts over).
def _current_event(events: list[dict], event_type: str) -> dict | None:
    for event in events:  # newest first
        if event["event_type"] == event_type:
            return event
        if event["event_type"] == "sandbox_authorised":
            return None
    return None


# Settles the payment with the gateway's answer and returns the payment as it now stands.
async def _settle(
    user: AuthenticatedUser, payment_id: str, outcome: str, reference: str | None, reason: str | None
) -> dict:
    try:
        await repo.settle_sandbox_payment(payment_id, user.id, outcome, reference, reason)
    except APIError as exc:
        raise _gateway_refusal(exc) from exc
    return await repo.fetch_payment_by_id(user.access_token, payment_id) or {}


async def sandbox_confirm(user: AuthenticatedUser, payment_id: str, otp: str) -> dict:
    """Second step: the one-time code. A wrong code changes nothing; the right one lets the gateway answer with the
    outcome it decided in the first step (paid, declined, or no answer yet)."""
    payment = await _own_gateway_payment(user, payment_id)
    if payment["status"] != "processing":
        raise HTTPException(status_code=409, detail=f"This payment is {payment['status']}, so it cannot be confirmed")
    events = await repo.fetch_recent_events(user.access_token, payment_id)
    authorised = next((e for e in events if e["event_type"] == "sandbox_authorised"), None)
    if authorised is None:
        raise HTTPException(status_code=409, detail="Start the payment first")
    if not sandbox.otp_matches(otp):
        raise HTTPException(status_code=422, detail="Incorrect code")
    scenario = (authorised.get("payload") or {}).get("scenario")
    if scenario == "success":
        return await _settle(user, payment_id, "successful", sandbox.new_reference(), None)
    if scenario in ("declined", "insufficient_funds"):
        return await _settle(user, payment_id, "failed", None, scenario)
    if _current_event(events, "sandbox_pending") is not None:
        return await sandbox_check(user, payment_id)
    return await _settle(user, payment_id, "processing", None, None)


async def sandbox_check(user: AuthenticatedUser, payment_id: str) -> dict:
    """Asks the gateway again about a payment that had not been answered. After `PENDING_SECONDS` it answers: paid."""
    payment = await _own_gateway_payment(user, payment_id)
    if payment["status"] != "processing":
        return payment
    events = await repo.fetch_recent_events(user.access_token, payment_id)
    pending = _current_event(events, "sandbox_pending")
    if pending is None:
        return payment
    waited = (datetime.now(UTC) - datetime.fromisoformat(pending["created_at"])).total_seconds()
    if waited < sandbox.PENDING_SECONDS:
        return payment
    return await _settle(user, payment_id, "successful", sandbox.new_reference(), None)
