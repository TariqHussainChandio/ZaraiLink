"""Order request and response shapes."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.common.payments.schemas import PaymentMethod
from app.common.phone import e164_phone

OrderStatus = Literal[
    "awaiting_payment",
    "pending",
    "confirmed",
    "processing",
    "ready",
    "dispatched",
    "delivery_failed",
    "delivered",
    "completed",
    "cancelled",
    "rejected",
    "payment_failed",
    "disputed",
    "refunded",
    "expired",
    "returned",
]


Fulfilment = Literal["delivery", "pickup"]


# One cart line sent at checkout.
class CartItemInput(BaseModel):
    listing_id: str
    quantity: int = Field(gt=0, le=100_000)


def _trimmed(max_length: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, max_length=max_length)


class CheckoutRequest(BaseModel):
    """What the buyer sends: the lines, how they get the goods, and the totals they were shown.

    There is no price or delivery charge here: both are the seller's (BR-09, D23). `expected_totals`, per seller id,
    only lets the database refuse a checkout whose price or charge changed since the buyer looked."""

    cart_items: list[CartItemInput] = Field(min_length=1, max_length=100)
    fulfilment: Fulfilment = "delivery"
    delivery_address: Annotated[str, _trimmed(300)] | None = None
    delivery_city: Annotated[str, _trimmed(80)] | None = None
    contact_phone: Annotated[str, _trimmed(30)]
    buyer_note: Annotated[str, _trimmed(500)] | None = None
    # How each seller's order will be paid, by seller id (cash on delivery when absent). An online method holds the
    # order back from its seller until it is paid (D22, D27).
    payment_methods: dict[str, PaymentMethod] = Field(default_factory=dict, max_length=100)
    expected_totals: dict[str, Annotated[float, Field(ge=0, allow_inf_nan=False)]] | None = None

    # A number the seller can actually ring, kept in E.164. A landline is fine; Pakistan is assumed without a code.
    @field_validator("contact_phone")
    @classmethod
    def _real_phone(cls, value: str) -> str:
        return e164_phone(value)

    @model_validator(mode="after")
    def _delivery_needs_an_address(self) -> "CheckoutRequest":
        if self.fulfilment == "delivery" and not (self.delivery_address and self.delivery_city):
            raise ValueError("A delivery address and city are required")
        return self


# Body for changing an order's status.
class UpdateOrderStatusRequest(BaseModel):
    to: OrderStatus
    # What the other side reads: required to reject, cancel or dispute, and from the admin settling a dispute (SRDS
    # §14), where it is stored as admin_action_reason. Refused with any other change.
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None
    # With `delivered` only: whether the cash on delivery was handed over with the goods.
    cash_collected: bool | None = None
    # With `dispatched` only: the seller's storage place the goods leave from (a dealer with more than one).
    location_id: UUID | None = None


# A short profile reference (buyer or seller).
class OrderProfileRef(BaseModel):
    id: str
    full_name: str


# A short listing reference shown on an order item.
class OrderListingRef(BaseModel):
    title: str
    unit: str


# One item of an order.
class OrderItem(BaseModel):
    id: str
    order_id: str
    listing_id: str | None
    quantity: float
    unit_price: float
    created_at: str
    # Copied from the listing when the order was placed, so the line still reads after the listing is gone.
    title: str | None = None
    unit: str | None = None
    image_url: str | None = None


# How many orders are in each tab of the order list.
class OrderCounts(BaseModel):
    open: int
    completed: int
    cancelled: int


# An order item with its listing attached.
class OrderItemWithListing(OrderItem):
    listing: OrderListingRef | None = None


# One order row as stored.
class Order(BaseModel):
    id: str
    buyer_id: str
    seller_id: str
    status: OrderStatus
    product_subtotal: float
    delivery_charge: float
    total: float
    # Shown as ZL-000123.
    order_number: int
    fulfilment: Fulfilment
    # Seen by the two parties and the admin only (row-level security); cleared when the buyer deletes their account.
    delivery_address: str | None = None
    delivery_city: str | None = None
    contact_phone: str | None = None
    buyer_note: str | None = None
    created_at: str
    updated_at: str
    # Why an admin cancelled the order or resolved its dispute (SRDS §14); null for every participant's move. The
    # platform holds no money (BR-11), so a cancellation moves none: money already paid is settled by buyer and seller.
    admin_action_reason: str | None = None
    # The buyer's or seller's reason for rejecting, cancelling or disputing.
    status_reason: str | None = None
    dispatched_at: str | None = None
    delivered_at: str | None = None
    # When the buyer said the goods arrived.
    received_at: str | None = None
    # When the seller got the order; empty while an online order is unpaid.
    submitted_at: str | None = None
    disputed_at: str | None = None


# The few fields of an order's payments the lists need, to tell an order that still wants paying from one that is paid.
class OrderPaymentSummary(BaseModel):
    method: str
    status: str
    created_at: str


# A buyer's request to send a whole order back, and what became of it.
class OrderReturn(BaseModel):
    status: Literal["requested", "approved", "rejected", "received"]
    reason: str
    decision_reason: str | None = None
    resellable: bool | None = None
    requested_at: str
    decided_at: str | None = None
    received_at: str | None = None


RefundMethod = Literal["cash", "bank_transfer", "jazzcash", "easypaisa"]


# Money the seller says they paid back, directly to the buyer (BR-11).
class OrderRefund(BaseModel):
    amount: float
    method: RefundMethod
    reference: str | None = None
    sent_at: str
    confirmed_at: str | None = None


_Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class ReturnRequest(BaseModel):
    reason: _Reason


class ReturnDecisionRequest(BaseModel):
    approve: bool
    # Required to refuse.
    reason: _Reason | None = None

    @model_validator(mode="after")
    def _refusal_needs_a_reason(self) -> "ReturnDecisionRequest":
        if not self.approve and self.reason is None:
            raise ValueError("Say why the return is refused")
        return self


class GoodsReceivedRequest(BaseModel):
    # Whether the goods can be sold again; only then do they go back to stock.
    resellable: bool


class RecordRefundRequest(BaseModel):
    amount: float = Field(gt=0, le=1_000_000_000, allow_inf_nan=False)
    method: RefundMethod
    reference: Annotated[str, _trimmed(100)] | None = None


# An order with its items, buyer and seller attached.
class OrderWithItems(Order):
    payments: list[OrderPaymentSummary] = []
    order_return: OrderReturn | None = None
    refund: OrderRefund | None = None
    # When a pending order expires or a delivered, paid one completes by itself.
    deadline_at: str | None = None
    # Until when the buyer may report a problem; null once disputed or before dispatch.
    dispute_until: str | None = None
    order_items: list[OrderItemWithListing] = []
    buyer: OrderProfileRef | None = None
    seller: OrderProfileRef | None = None


# One entry of an order's status history.
class OrderStatusHistoryEntry(BaseModel):
    id: str
    order_id: str
    from_status: OrderStatus | None
    to_status: OrderStatus
    changed_by: str | None
    created_at: str


# Body for an admin cancelling an order, with a reason.
class AdminCancelOrderRequest(BaseModel):
    # guard_orders_update refuses an admin cancellation without a reason (23514); trimmed and required here too.
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


# One line of the server cart, checked against the listing as it is now (cart_lines).
class CartLine(BaseModel):
    listing_id: str
    quantity: int
    seller_id: str
    title: str
    unit: str
    image: str | None = None
    # Today's price, and the one the buyer last saw and accepted.
    price: float
    seen_price: float
    # A word only, never the stock figure (SRDS §15).
    problem: Literal["unavailable", "not_enough", "price_changed"] | None = None


class CartQuantityRequest(BaseModel):
    quantity: int = Field(gt=0, le=100_000)
    # True when the buyer accepts the listing's new price.
    accept_price: bool = False


class CartMergeRequest(BaseModel):
    items: list[CartItemInput] = Field(max_length=100)
