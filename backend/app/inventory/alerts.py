"""Alerts and settings (B2 sub-lane; SRDS §17-§18, D30 W2): which products are low or out of stock at which of the
dealer's places, where more could be moved from, and the dealer's alert preferences. The default location is judged by
the same rule as the low-stock notification (notify_inventory_stock_low) and the buyer-facing availability word
(listing_availability): it is the stock the marketplace sells from (D8), against the product's reorder threshold.
"""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.inventory import repository as repo
from app.inventory.products import product_view
from app.inventory.schemas import AlertSettings, AlertSettingsInput, StockAlert

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


def _level(view: dict, location_id: str) -> float | None:
    """What a location holds of a product; None when the product was never kept there."""
    return next((float(s["quantity"]) for s in view["stock"] if s["location_id"] == location_id), None)


def _source(view: dict, locations: list[dict], location_id: str | None) -> tuple[dict | None, float]:
    """The other place holding the most of this product: where the dealer could move some from."""
    best: dict | None = None
    most = 0.0
    for location in locations:
        quantity = _level(view, location["id"]) or 0.0
        if location["id"] != location_id and quantity > most:
            best, most = location, quantity
    return best, most


def minimum_at(view: dict, location_id: str | None) -> float | None:
    """The place's own minimum for a product (D30 W3), or None when the product's reorder level applies there."""
    rules = view.get("minimums") or []
    return next((float(m["min_quantity"]) for m in rules if m["location_id"] == location_id), None)


def stock_alert(view: dict, location: dict | None, locations: list[dict]) -> dict | None:
    """The alert for one product at one place, or None when there is nothing to say. The default place is always
    weighed, since the marketplace sells from it; another for goods kept there or given a minimum of their own."""
    location_id = location["id"] if location else None
    level = _level(view, location_id) if location_id else 0.0
    minimum = minimum_at(view, location_id)
    if level is None and minimum is None and location and not location["is_default"]:
        return None
    quantity = level or 0.0
    threshold = float(view["reorder_threshold"]) if minimum is None else minimum
    if quantity <= 0:
        status = "out_of_stock"
    elif quantity <= threshold:
        status = "low_stock"
    else:
        return None
    source, held = _source(view, locations, location_id)
    return {
        "product_id": view["id"],
        "sku": view["sku"],
        "name": view["name"],
        "unit": view["unit"],
        "location_id": location_id,
        "location_name": location["name"] if location else None,
        "quantity": quantity,
        "reorder_threshold": threshold,
        "status": status,
        "from_location_id": source["id"] if source else None,
        "from_location_name": source["name"] if source else None,
        "from_quantity": held if source else None,
    }


def alerts_for(views: list[dict], locations: list[dict], location_id: str | None = None) -> list[dict]:
    """The alerts of many products over the open places, or over one of them."""
    open_places = [location for location in locations if location["is_active"]]
    scope: list[dict | None] = [p for p in open_places if location_id is None or p["id"] == location_id]
    # A dealer with no place yet has nothing anywhere.
    if not locations:
        scope = [None]
    alerts = (stock_alert(view, place, open_places) for view in views for place in scope)
    # Out of stock first (it stops marketplace sales), then the lowest quantity.
    return sorted(
        (a for a in alerts if a is not None),
        key=lambda a: (a["status"] != "out_of_stock", a["quantity"], a["name"], a["location_name"] or ""),
    )


# Lists the dealer's stock alerts, optionally only low or only out of stock, over every place or one.
async def list_alerts(user: AuthenticatedUser, status: str | None = None, location_id: str | None = None) -> list[dict]:
    # Every active product is weighed, not a page of them: an alert list that skips products is wrong, not short.
    rows = await repo.fetch_products(user.access_token, include_inactive=False, paged=False)
    locations = await repo.fetch_all_locations(user.access_token)
    default_id = next((place["id"] for place in locations if place["is_default"]), None)
    alerts = alerts_for([product_view(row, default_id) for row in rows], locations, location_id)
    return [a for a in alerts if status is None or a["status"] == status]


# Reads the dealer's alert settings, or the defaults if never saved.
async def get_settings(user: AuthenticatedUser) -> dict:
    # A dealer who never saved settings sees the table's defaults; a read writes nothing.
    settings = await repo.fetch_alert_settings(user.access_token)
    if settings is not None:
        return settings
    return {"dealer_id": user.id, **AlertSettingsInput().model_dump(), "updated_at": None}


# Saves the dealer's alert settings.
async def save_settings(user: AuthenticatedUser, fields: dict) -> dict:
    return await repo.upsert_alert_settings(user.access_token, user.id, fields)


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: every stock alert of the dealer.
@router.get("/alerts", response_model=list[StockAlert])
async def get_alerts(location_id: UUID | None = None, user: AuthenticatedUser = Depends(require_dealer)) -> list[dict]:
    return await list_alerts(user, None, str(location_id) if location_id else None)


# GET: only the low-stock alerts.
@router.get("/alerts/low-stock", response_model=list[StockAlert])
async def get_low_stock(
    location_id: UUID | None = None, user: AuthenticatedUser = Depends(require_dealer)
) -> list[dict]:
    return await list_alerts(user, "low_stock", str(location_id) if location_id else None)


# GET: only the out-of-stock alerts.
@router.get("/alerts/out-of-stock", response_model=list[StockAlert])
async def get_out_of_stock(
    location_id: UUID | None = None, user: AuthenticatedUser = Depends(require_dealer)
) -> list[dict]:
    return await list_alerts(user, "out_of_stock", str(location_id) if location_id else None)


# GET: the dealer's alert settings.
@router.get("/alerts/settings", response_model=AlertSettings)
async def get_alert_settings(user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await get_settings(user)


# PUT: saves the dealer's alert settings.
@router.put("/alerts/settings", response_model=AlertSettings)
async def put_alert_settings(request: AlertSettingsInput, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await save_settings(user, request.model_dump())
