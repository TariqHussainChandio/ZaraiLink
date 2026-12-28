"""Pydantic models for the dealer Inventory Management System (B1, docs/plan-inventory.md §2; B2 routes).

They mirror supabase/migrations/20261021080000_inventory_data_model.sql and 20261022090000_inventory_sync.sql.
"""

import re
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, model_validator

# SRDS §24: every stock change carries one of these sources.
MovementSource = Literal[
    "ZARAILINK_ORDER",
    "ZARAILINK_RETURN",
    "LOCAL_SALE",
    "PURCHASE",
    "RESTOCK",
    "MANUAL_ADJUSTMENT",
    "DAMAGE",
    "EXPIRY",
    "TRANSFER",
    "OTHER",
    "SUPPLIER_RETURN",
]
MovementDirection = Literal["in", "out"]
LocationKind = Literal["shop", "godown", "shelf", "other"]
PurchaseStatus = Literal["draft", "part_received", "received", "cancelled"]
SyncStatus = Literal["applied", "skipped_duplicate", "failed"]


# What numeric(12, 2) holds, the bound the database checks on every stock quantity and every figure a dealer types
# (20261021080000_inventory_data_model.sql).
NUMERIC_LIMIT = 10_000_000_000


def _two_decimals_at_most(value: float) -> float:
    """B1 refuses a finer figure rather than round it into the ledger; the API refuses it the same way, as a field
    error, instead of rounding 1.255 to 1.25 before the database ever sees it."""
    # repr is the shortest text that reads back as the same float, so 1.255 is read as 1.255, not as its binary value.
    # The exponent is a letter only for NaN and infinity, which allow_inf_nan has already refused.
    exponent = Decimal(repr(value)).as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        raise ValueError("Use at most two decimals")
    return value


# A quantity of stock: finite (JSON NaN and Infinity are refused, not passed on), more than zero, two decimals.
Quantity = Annotated[float, Field(gt=0, lt=NUMERIC_LIMIT, allow_inf_nan=False), AfterValidator(_two_decimals_at_most)]

# A counted or received quantity: as Quantity, but nothing is a valid answer.
CountedQuantity = Annotated[
    float, Field(ge=0, lt=NUMERIC_LIMIT, allow_inf_nan=False), AfterValidator(_two_decimals_at_most)
]

# The days a report, an export or the ledger filter may name. The ledger starts in 2026, so a year outside this range
# is a typing slip; the far end also keeps `to` + 1 day, the exclusive bound of every period read, a real date
# (9999-12-31 would overflow into a 500).
FIRST_DAY = date(2000, 1, 1)
LAST_DAY = date(2099, 12, 31)
_ISO_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")


def _calendar_day(value: object) -> object:
    """A period is whole days written YYYY-MM-DD. Pydantic also reads a timestamp at midnight ('2026-10-01T00:00:00',
    or 1790812800 seconds) as that day; a client sending one has mixed up its units, so it is refused, not guessed."""
    if isinstance(value, str) and _ISO_DAY.fullmatch(value):
        return value
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    raise ValueError("Use a date written YYYY-MM-DD")


# Refuses a day outside the range the API accepts.
def _within_range(value: date) -> date:
    if not FIRST_DAY <= value <= LAST_DAY:
        raise ValueError(f"Use a date from {FIRST_DAY.isoformat()} to {LAST_DAY.isoformat()}")
    return value


Day = Annotated[date, BeforeValidator(_calendar_day), AfterValidator(_within_range)]
# A price, cost or threshold: the same, but zero is allowed.
Amount = Annotated[float, Field(ge=0, lt=NUMERIC_LIMIT, allow_inf_nan=False), AfterValidator(_two_decimals_at_most)]

# Length caps on every free-text input (B2 verification F8: a 1 MB product name was accepted). The app's forms set no
# limit of their own, so these follow the dealer application's caps (dealer/schemas.py: a business name is 120, an
# address 300): a name or code fits a label, a reference fits an invoice number, a note or reason fits a paragraph.
NAME_MAX = 120
UNIT_MAX = 40
REFERENCE_MAX = 80
CONTACT_MAX = 120
ADDRESS_MAX = 300
TEXT_MAX = 1000

# A name or SKU: something there, and short enough for a label.
Name = Annotated[str, Field(min_length=1, max_length=NAME_MAX)]
Unit = Annotated[str, Field(min_length=1, max_length=UNIT_MAX)]
Address = Annotated[str, Field(max_length=ADDRESS_MAX)]
Contact = Annotated[str, Field(max_length=CONTACT_MAX)]
Reference = Annotated[str, Field(max_length=REFERENCE_MAX)]
Note = Annotated[str, Field(max_length=TEXT_MAX)]
# The limits of the columns in 20261229150000_inventory_warehouses.sql.
City = Annotated[str, Field(max_length=80)]
Keeper = Annotated[str, Field(max_length=120)]
Phone = Annotated[str, Field(max_length=30)]
Capacity = Quantity
# A reason the ledger shows: at least one character that is not a space (record_movement trims it).
Reason = Annotated[str, Field(min_length=1, max_length=TEXT_MAX, pattern=r"\S")]

# The days a purchase may be dated (B2 verification F6). A plain string let Postgres read "infinity", "epoch" and
# "0001-01-01" as dates. The IMS starts in 2026, so nothing it records predates 2000; a year ahead covers a purchase
# entered before the goods are due.
EARLIEST_PURCHASE = date(2000, 1, 1)
PURCHASE_LEAD = timedelta(days=365)


# Refuses a purchase date too far in the past or the future.
def _plausible_purchase_day(value: date) -> date:
    latest = datetime.now(UTC).date() + PURCHASE_LEAD
    if not EARLIEST_PURCHASE <= value <= latest:
        raise ValueError(f"A purchase date must be between {EARLIEST_PURCHASE.isoformat()} and {latest.isoformat()}")
    return value


PurchaseDay = Annotated[date, AfterValidator(_plausible_purchase_day)]

# The most lines one purchase takes, the bound create_purchase and replace_purchase_items hold too (B2
# re-verification N3): far beyond a real delivery note, and a bounded payload.
PURCHASE_LINES_MAX = 200


# A storage place (shop, godown, shelf) as the API returns it.
class Location(BaseModel):
    id: str
    dealer_id: str
    name: str
    kind: LocationKind
    address: str | None = None
    city: str | None = None
    keeper_name: str | None = None
    keeper_phone: str | None = None
    capacity: float | None = None
    is_default: bool
    is_active: bool
    created_at: str
    updated_at: str


# Body to create a location.
class LocationInput(BaseModel):
    name: Name
    kind: LocationKind = "shop"
    address: Address | None = None
    city: City | None = None
    keeper_name: Keeper | None = None
    keeper_phone: Phone | None = None
    capacity: Capacity | None = None
    is_default: bool = False
    is_active: bool = True


# A supplier as the API returns it.
class Supplier(BaseModel):
    id: str
    dealer_id: str
    name: str
    contact: str | None = None
    products_supplied: str | None = None
    notes: str | None = None
    is_active: bool
    created_at: str
    updated_at: str


# Body to create a supplier.
class SupplierInput(BaseModel):
    name: Name
    contact: Contact | None = None
    products_supplied: Note | None = None
    notes: Note | None = None
    is_active: bool = True


# A product in the dealer's own catalogue.
class Product(BaseModel):
    id: str
    dealer_id: str
    sku: str
    name: str
    category_id: str | None = None
    unit: str
    cost_price: float | None = None
    selling_price: float | None = None
    reorder_threshold: float
    is_active: bool
    created_at: str
    updated_at: str


# Body to create a product.
class ProductInput(BaseModel):
    sku: Name
    name: Name
    category_id: str | None = None
    unit: Unit = "unit"
    cost_price: Amount | None = None
    selling_price: Amount | None = None
    reorder_threshold: Amount = 0
    is_active: bool = True


# The quantity of one product at one location.
class StockLevel(BaseModel):
    product_id: str
    location_id: str
    dealer_id: str
    quantity: float
    updated_at: str


# One line of the stock ledger.
class Movement(BaseModel):
    id: str
    dealer_id: str
    product_id: str
    location_id: str
    direction: MovementDirection
    source: MovementSource
    quantity: float
    quantity_before: float
    quantity_after: float
    reason: str | None = None
    actor: str | None = None
    order_id: str | None = None
    order_item_id: str | None = None
    purchase_id: str | None = None
    transfer_id: str | None = None
    # Set on an undo: the entry it reverses (D30).
    reversal_of: str | None = None
    created_at: str


# One product of a transfer: how much left, and how much arrived once it is received.
class TransferLine(BaseModel):
    product_id: str
    quantity_sent: float
    quantity_received: float | None = None


# Goods moving from one place to another.
class Transfer(BaseModel):
    id: str
    from_location_id: str
    to_location_id: str
    status: Literal["sent", "received", "cancelled"]
    vehicle: str | None = None
    shortage_reason: str | None = None
    sent_at: str
    closed_at: str | None = None
    lines: list[TransferLine]


# One product to send.
class SendLine(BaseModel):
    product_id: str
    quantity: Quantity


# Body to send goods to another place.
class TransferInput(BaseModel):
    from_location_id: str
    to_location_id: str
    lines: Annotated[list[SendLine], Field(min_length=1, max_length=50)]
    vehicle: Annotated[str, Field(max_length=80)] | None = None


# How much of one product arrived (nothing is a valid answer).
class ReceivedLine(BaseModel):
    product_id: str
    quantity: CountedQuantity


# Body to receive goods, with a reason when any are short.
class ReceiveInput(BaseModel):
    lines: Annotated[list[ReceivedLine], Field(min_length=1, max_length=50)]
    shortage_reason: Annotated[str, Field(max_length=300)] | None = None


# One product on a count: what was counted and what the records said then.
class CountLine(BaseModel):
    product_id: str
    counted: float | None = None
    expected: float | None = None


# A count of one place.
class StockCount(BaseModel):
    id: str
    location_id: str
    status: Literal["open", "posted", "cancelled"]
    started_at: str
    closed_at: str | None = None
    lines: list[CountLine]


# Body to start (or reopen) the count of a place.
class CountInput(BaseModel):
    location_id: str


# Body to record what was counted for one product; null clears it.
class CountLineInput(BaseModel):
    counted: CountedQuantity | None


# What posting a count changed.
class CountPosted(BaseModel):
    corrected: int


# Goods kept for one order that has not taken them from stock yet.
class Reservation(BaseModel):
    product_id: str
    order_id: str
    order_number: int
    status: str
    quantity: float


# What one order needs from one place, and what is there.
class SourceLine(BaseModel):
    product_id: str
    name: str
    unit: str
    needed: float
    available: float


# A place an order could be sent from.
class DispatchSource(BaseModel):
    location_id: str
    name: str
    city: str | None = None
    is_default: bool
    enough: bool
    lines: list[SourceLine]


# One line of a purchase.
class PurchaseItem(BaseModel):
    id: str
    purchase_id: str
    dealer_id: str
    product_id: str
    location_id: str
    quantity: float
    unit_cost: float | None = None
    quantity_received: float = 0
    created_at: str


# How much of one product went back to the supplier of a purchase.
class ReturnedQuantity(BaseModel):
    product_id: str
    quantity: float


# One line of a purchase as the dealer sends it.
class PurchaseItemInput(BaseModel):
    product_id: str
    location_id: str
    quantity: Quantity
    unit_cost: Amount | None = None


# A purchase with its lines.
class Purchase(BaseModel):
    id: str
    dealer_id: str
    supplier_id: str | None = None
    reference: str | None = None
    status: PurchaseStatus
    purchased_on: str
    received_at: str | None = None
    notes: str | None = None
    created_at: str
    updated_at: str
    items: list[PurchaseItem] = []
    # Filled when one purchase is read; the list leaves it empty.
    returned: list[ReturnedQuantity] = []


# What arrived of one line, with the lot and expiry printed on the goods.
class ReceiptLine(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_id: str
    quantity: Quantity
    # Left out: the place the line was ordered for.
    location_id: str | None = None
    lot_number: Annotated[str, Field(max_length=60)] | None = None
    expiry_date: date | None = None


# Body to receive part of a purchase.
class ReceiptInput(BaseModel):
    lines: Annotated[list[ReceiptLine], Field(min_length=1, max_length=PURCHASE_LINES_MAX)]


# Body to send goods back to the supplier of a purchase.
class SupplierReturnInput(BaseModel):
    product_id: str
    location_id: str
    quantity: Quantity
    reason: Annotated[str, Field(min_length=1, max_length=200)]


# One lot's goods at one place, with how long they have left.
class Batch(BaseModel):
    batch_id: str
    product_id: str
    product_name: str
    unit: str
    location_id: str
    location_name: str
    lot_number: str | None = None
    expiry_date: str
    # Below zero once the lot has expired.
    days_left: int
    quantity: float


class RemoveExpiredInput(BaseModel):
    location_id: str


class BatchRemoved(BaseModel):
    movement_id: str


# Body to create a draft purchase.
class PurchaseInput(BaseModel):
    supplier_id: str | None = None
    reference: Reference | None = None
    purchased_on: PurchaseDay | None = None
    notes: Note | None = None
    items: Annotated[list[PurchaseItemInput], Field(max_length=PURCHASE_LINES_MAX)] = []


# The dealer's alert settings.
class AlertSettings(BaseModel):
    dealer_id: str
    default_reorder_threshold: float
    notify_low_stock: bool
    notify_sync_failure: bool
    # None until the dealer first saves settings: the defaults are shown without writing a row on a read.
    updated_at: str | None = None


# Body to save the alert settings.
class AlertSettingsInput(BaseModel):
    default_reorder_threshold: Amount = 0
    notify_low_stock: bool = True
    notify_sync_failure: bool = True


# One entry of the marketplace sync log.
class SyncLogEntry(BaseModel):
    id: str
    dealer_id: str
    order_event_id: str
    # Which order, line and listing the event is about, so the dealer can fix the cause before retrying (null on a
    # row whose order or listing has since been deleted).
    order_id: str | None = None
    order_item_id: str | None = None
    listing_id: str | None = None
    status: SyncStatus
    error: str | None = None
    attempts: int
    processed_at: str


class ReconciliationRow(BaseModel):
    """SRDS §25 per product: the ledger's totals by source, and whether they add up to the stock on hand."""

    product_id: str
    marketplace_sales: float
    local_sales: float
    adjustments: float
    restocks_and_purchases: float
    losses: float
    transfers: float
    other: float
    ledger_total: float
    current_stock: float
    balanced: bool


# ---- B2 additions -------------------------------------------------------------------------------------------------


# Body to update a location; every field is optional.
class LocationUpdateInput(BaseModel):
    name: Name | None = None
    kind: LocationKind | None = None
    address: Address | None = None
    city: City | None = None
    keeper_name: Keeper | None = None
    keeper_phone: Phone | None = None
    capacity: Capacity | None = None
    is_default: bool | None = None
    is_active: bool | None = None


# Body to update a supplier; every field is optional.
class SupplierUpdateInput(BaseModel):
    name: Name | None = None
    contact: Contact | None = None
    products_supplied: Note | None = None
    notes: Note | None = None
    is_active: bool | None = None


# Body to update a product; every field is optional.
class ProductUpdateInput(BaseModel):
    sku: Name | None = None
    name: Name | None = None
    category_id: str | None = None
    unit: Unit | None = None
    cost_price: Amount | None = None
    selling_price: Amount | None = None
    reorder_threshold: Amount | None = None
    is_active: bool | None = None


# The id and title of a linked marketplace listing.
class ListingSummary(BaseModel):
    id: str
    title: str


# A product's quantity at one location.
class ProductStock(BaseModel):
    location_id: str
    quantity: float


class PlaceMinimum(BaseModel):
    location_id: str
    min_quantity: float


class ProductView(Product):
    """A product with where its stock is and the marketplace listings it feeds (D8)."""

    stock: list[ProductStock] = []
    # The places given a minimum of their own (D30 W3); elsewhere reorder_threshold applies.
    minimums: list[PlaceMinimum] = []
    total_quantity: float
    # The stock the marketplace sells from: the default location's (D8, apply_order_dispatch).
    default_location_quantity: float
    listings: list[ListingSummary] = []


# Body to set a product's minimum at one place; null goes back to the product's reorder level.
class MinimumInput(BaseModel):
    min_quantity: Amount | None


# Body to link a marketplace listing to a product.
class ListingLinkInput(BaseModel):
    listing_id: str


class StockInInput(BaseModel):
    """Stock In (SRDS §22-§23): new stock arriving by hand. Purchases from a supplier go through /purchases."""

    product_id: str
    location_id: str
    quantity: Quantity
    reason: Note | None = None


StockOutSource = Literal["LOCAL_SALE", "DAMAGE", "EXPIRY", "OTHER"]


class StockOutInput(BaseModel):
    """Stock Out (SRDS §22-§23): a local sale, a loss, or own use (OTHER). A loss or own use needs a reason, as
    record_movement enforces; checked here too so the dealer gets a field error, not a database one."""

    product_id: str
    location_id: str
    source: StockOutSource
    quantity: Quantity
    reason: Note | None = None

    # Requires a reason for every stock-out except a local sale.
    @model_validator(mode="after")
    def _reason_when_required(self) -> Self:
        if self.source != "LOCAL_SALE" and not (self.reason and self.reason.strip()):
            raise ValueError(f"A {self.source} movement needs a reason")
        return self


class AdjustmentInput(BaseModel):
    """A manual correction (SRDS §23): always with a reason, so the ledger explains every change."""

    product_id: str
    location_id: str
    direction: MovementDirection
    quantity: Quantity
    reason: Reason


class PurchaseUpdateInput(BaseModel):
    """Edits a draft purchase. `items`, when sent, replaces every line."""

    supplier_id: str | None = None
    reference: Reference | None = None
    purchased_on: PurchaseDay | None = None
    notes: Note | None = None
    items: Annotated[list[PurchaseItemInput], Field(max_length=PURCHASE_LINES_MAX)] | None = None


StockAlertStatus = Literal["low_stock", "out_of_stock"]


# A total in one unit: unlike units are never added together (D30).
class UnitQuantity(BaseModel):
    unit: str
    quantity: float


# One low or out-of-stock alert.
class StockAlert(BaseModel):
    product_id: str
    sku: str
    name: str
    unit: str
    location_id: str | None = None
    location_name: str | None = None
    quantity: float
    reorder_threshold: float
    status: StockAlertStatus
    # The other place holding the most of this product, when one holds any: where to move more from.
    from_location_id: str | None = None
    from_location_name: str | None = None
    from_quantity: float | None = None


# The headline figures of the dashboard.
class DashboardTotals(BaseModel):
    products: int
    stock_by_unit: list[UnitQuantity]
    low_stock: int
    out_of_stock: int
    # Stock on hand at cost price; a product with no cost price adds nothing.
    inventory_value: float


# Units in and out on one day.
class TrendPoint(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    date: str
    in_: float = Field(alias="in")
    out: float


class Dashboard(BaseModel):
    """SRDS §18: the figures, the recent activity, the alerts and the stock trend."""

    totals: DashboardTotals
    recent_movements: list[Movement]
    recent_adjustments: list[Movement]
    recent_restocks: list[Movement]
    recent_purchases: list[Purchase]
    alerts: list[StockAlert]
    # The dealer's units, and the one the trend counts.
    units: list[str]
    unit: str | None = None
    trend: list[TrendPoint]
    sync_failures: int


# How many sync events a retry applied.
class RetryResult(BaseModel):
    applied: int


# ---- B5: reports, analytics, reconciliation, exports (SRDS §17, §18, §25) ----------------------------------------

ReportName = Literal[
    "stock-summary",
    "valuation",
    "movements-by-source",
    "low-out-of-stock",
    "supplier-purchases",
    "sales-split",
    "analytics",
    "reconciliation",
]


class ReportPeriod(BaseModel):
    """The Pakistan days a report covers, both ends included, and when it was computed (its stock is as of then)."""

    model_config = ConfigDict(populate_by_name=True)

    from_: date = Field(alias="from")
    to: date
    generated_at: str


# One product's row of the stock summary report.
class StockSummaryRow(BaseModel):
    product_id: str
    sku: str
    name: str
    unit: str
    location_id: str
    location_name: str
    quantity: float
    # Units into and out of this location in the period, transfers included: they change what a location holds.
    period_in: float
    period_out: float


# The stock summary report.
class StockSummaryReport(ReportPeriod):
    rows: list[StockSummaryRow]
    totals: list[UnitQuantity]


# One product's row of the valuation report.
class ValuationRow(BaseModel):
    product_id: str
    sku: str
    name: str
    unit: str
    quantity: float
    cost_price: float | None = None
    # None when the product has no cost price: an unknown value is not a zero one.
    value: float | None = None
    period_in: float
    period_out: float


# The stock valuation report.
class ValuationReport(ReportPeriod):
    rows: list[ValuationRow]
    total_value: float
    # Products holding stock with no cost price, left out of total_value.
    products_without_cost: int


# Units in and out for one movement source.
class SourceTotal(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    source: MovementSource
    in_: float = Field(alias="in")
    out: float
    net: float
    movements: int


# The movements-by-source report.
class MovementsBySourceReport(ReportPeriod):
    units: list[str]
    unit: str | None = None
    rows: list[SourceTotal]


# An alert row with the period's outflow and the days the stock will last.
class LowStockRow(StockAlert):
    period_out: float
    daily_out: float
    # Days the default location's stock lasts at the period's pace; None when nothing went out.
    days_of_cover: float | None = None


# The low and out-of-stock report.
class LowOutOfStockReport(ReportPeriod):
    rows: list[LowStockRow]
    low_stock: int
    out_of_stock: int


# One supplier's received purchases in the period.
class SupplierPurchaseRow(BaseModel):
    supplier_id: str | None = None
    supplier_name: str
    purchases: int
    quantities: list[UnitQuantity]
    cost: float
    # Lines received without a unit cost, so left out of `cost`.
    lines_without_cost: int


# The supplier purchases report.
class SupplierPurchasesReport(ReportPeriod):
    rows: list[SupplierPurchaseRow]
    total_purchases: int
    totals: list[UnitQuantity]
    total_cost: float


# Marketplace and local sales on one day.
class SalesDay(BaseModel):
    date: str
    marketplace: float
    local: float


# One product's marketplace and local sales.
class SalesProduct(BaseModel):
    product_id: str
    sku: str
    name: str
    marketplace: float
    local: float
    total: float


class SalesSplitReport(ReportPeriod):
    """Marketplace orders (ZARAILINK_ORDER) against local sales (LOCAL_SALE), net of any returned units."""

    units: list[str]
    unit: str | None = None

    by_day: list[SalesDay]
    by_product: list[SalesProduct]
    marketplace_total: float
    local_total: float


# A product with its units out, for the fast and slow movers.
class MoverRow(BaseModel):
    product_id: str
    sku: str
    name: str
    out_quantity: float
    daily_out: float


# A best-selling product with its units sold.
class BestSellerRow(BaseModel):
    product_id: str
    sku: str
    name: str
    quantity: float


# The analytics report: trend, fast and slow movers, best sellers.
class AnalyticsReport(ReportPeriod):
    units: list[str]
    unit: str | None = None
    trend: list[TrendPoint]
    fast_movers: list[MoverRow]
    slow_movers: list[MoverRow]
    best_sellers: list[BestSellerRow]


# A reconciliation row with the product's SKU and name.
class ReconciliationReportRow(ReconciliationRow):
    sku: str
    name: str


class ReconciliationReport(BaseModel):
    """SRDS §25 over the whole ledger (it must add up to the stock on hand, so it has no period), unbalanced first."""

    generated_at: str
    unbalanced: int
    rows: list[ReconciliationReportRow]


# Body to export a report as a CSV file.
class ExportInput(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    report: ReportName
    location_id: UUID | None = None
    unit: str | None = Field(default=None, max_length=40)
    # Inclusive Pakistan days, last 30 days by default; reconciliation covers the whole ledger and ignores them.
    from_: Day | None = Field(default=None, alias="from")
    to: Day | None = None


# The signed download link of an export.
class ExportResult(BaseModel):
    url: str
    expires_at: str
