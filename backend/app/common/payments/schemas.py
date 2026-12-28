"""Payment request and response shapes (no escrow or wallet, BR-11)."""

from typing import Literal

from pydantic import BaseModel

PaymentStatus = Literal["pending", "processing", "successful", "failed", "cancelled", "refunded"]
# Cash on delivery is decided by the seller; the other three go through the payment gateway (common/payments/gateways).
PaymentMethod = Literal["cod", "jazzcash", "easypaisa", "card"]
GATEWAY_METHODS = ("jazzcash", "easypaisa", "card")


# Body for starting a payment: the order and the method.
class InitiatePaymentRequest(BaseModel):
    order_id: str
    method: PaymentMethod
    # Deliberately no `amount` field — see payments_service.initiate_payment's docstring.


# Body for paying an unpaid order another way.
class ChangeMethodRequest(BaseModel):
    order_id: str
    method: PaymentMethod


# One payment row.
class Payment(BaseModel):
    id: str
    order_id: str
    buyer_id: str
    amount: float
    currency: str
    method: str
    provider: str
    provider_transaction_ref: str | None
    status: PaymentStatus
    created_at: str
    updated_at: str


# One event in a payment's history.
class PaymentTransaction(BaseModel):
    id: str
    payment_id: str
    event_type: str
    payload: dict | None = None
    created_at: str


# Body for the gateway's first step: a wallet number, or the card. Nothing here is stored (BR-14).
class SandboxStartRequest(BaseModel):
    mobile: str | None = None
    card_number: str | None = None
    expiry: str | None = None
    cvc: str | None = None


# Body for the gateway's second step: the one-time code.
class SandboxConfirmRequest(BaseModel):
    otp: str


# The methods this server offers right now, so the app never shows one the server would refuse.
class PaymentMethods(BaseModel):
    methods: list[PaymentMethod]


# The gateway's answer to the first step: the payment (now processing), where the code was sent and the code hint.
class SandboxChallenge(BaseModel):
    payment: Payment
    sent_to: str
    otp_hint: str
