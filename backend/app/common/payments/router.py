"""Payment routes: start a payment, read it, and mark it received or failed."""

from fastapi import APIRouter, Depends, Header

from app.auth.dependencies import AuthenticatedUser, require_authenticated_user
from app.common import idempotency
from app.common.pagination import Page, paginate
from app.common.payments import service
from app.common.payments.schemas import (
    InitiatePaymentRequest,
    MarkPaymentFailedRequest,
    Payment,
    PaymentMethods,
    PaymentTransaction,
    SandboxChallenge,
    SandboxConfirmRequest,
    SandboxStartRequest,
)

router = APIRouter(prefix="/api/v1/payments", tags=["payments"])


# Lists the payment methods on offer: cash on delivery always, the gateway methods only when PAYMENTS_MODE allows them.
# Declared before the `/{payment_id}` routes so "methods" is not read as an id.
@router.get("/methods", response_model=PaymentMethods)
async def payment_methods(_: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return {"methods": service.offered_methods()}


# Starts a payment for an order (safe to retry with an idempotency key).
@router.post("", response_model=Payment)
async def initiate_payment(
    request: InitiatePaymentRequest,
    user: AuthenticatedUser = Depends(require_authenticated_user),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> dict:
    claim = await idempotency.begin(user, idempotency_key, "payments.initiate", idempotency.fingerprint(request))
    if claim and claim.replay is not None:
        return claim.replay
    finished = False
    try:
        payment = await service.initiate_payment(user, request.order_id, request.method)
        if claim:
            await claim.complete(200, payment)
        finished = True
        return payment
    finally:
        if claim and not finished:
            await claim.abandon()


# Returns one payment.
@router.get("/{payment_id}", response_model=Payment)
async def get_payment(payment_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.fetch_payment_by_id(user, payment_id)


# Returns the payment of an order, or null.
@router.get("/by-order/{order_id}", response_model=Payment | None)
async def get_payment_by_order(
    order_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict | None:
    return await service.fetch_payment_by_order_id(user, order_id)


# Lists the transaction events of a payment.
@router.get("/{payment_id}/transactions", response_model=list[PaymentTransaction])
async def list_payment_transactions(
    payment_id: str, user: AuthenticatedUser = Depends(require_authenticated_user), page: Page = Depends(paginate)
) -> list[dict]:
    return page.finish(await service.fetch_payment_transactions(user, payment_id))


# Marks a payment as received.
@router.patch("/{payment_id}/received", response_model=Payment)
async def mark_received(payment_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.mark_payment_received(user, payment_id)


# Marks a payment as failed, with an optional reason.
@router.patch("/{payment_id}/failed", response_model=Payment)
async def mark_failed(
    payment_id: str,
    request: MarkPaymentFailedRequest,
    user: AuthenticatedUser = Depends(require_authenticated_user),
) -> dict:
    return await service.mark_payment_failed(user, payment_id, request.reason)


# Gateway step 1: the wallet number or card; the payment moves to processing and a one-time code is "sent".
@router.post("/{payment_id}/sandbox/start", response_model=SandboxChallenge)
async def sandbox_start(
    payment_id: str, request: SandboxStartRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict:
    return await service.sandbox_start(user, payment_id, request)


# Gateway step 2: the one-time code; the payment is paid, declined, or still waiting for the gateway.
@router.post("/{payment_id}/sandbox/confirm", response_model=Payment)
async def sandbox_confirm(
    payment_id: str, request: SandboxConfirmRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict:
    return await service.sandbox_confirm(user, payment_id, request.otp)


# Asks the gateway again about a payment it had not answered.
@router.post("/{payment_id}/sandbox/check", response_model=Payment)
async def sandbox_check(payment_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.sandbox_check(user, payment_id)
