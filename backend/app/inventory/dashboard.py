"""The inventory dashboard (B2 sub-lane; SRDS §18): total products, stock units, low and out of stock, inventory value,
recent movements, adjustments and restocks, alerts, and the stock trend, in one read.
"""

import asyncio
from collections import defaultdict
from datetime import timedelta
from typing import cast
from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.inventory import repository as repo
from app.inventory.alerts import alerts_for
from app.inventory.days import day_of, day_start, today
from app.inventory.products import product_view
from app.inventory.schemas import Dashboard
from app.inventory.units import by_unit, unit_choice

TREND_DAYS = 30
RECENT = 10
RECENT_SHORT = 5
# Purchases read to find the latest ones delivered to one place.
PURCHASES_SEARCHED = 50

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


def daily_trend(movements: list[dict], days: int = TREND_DAYS) -> list[dict]:
    """Units in and out per Pakistan day for the last `days` days, today included, with empty days as zero so a chart
    has no gaps. Transfers are left out by the caller: they move stock between the dealer's own places."""
    first = today() - timedelta(days=days - 1)
    totals: dict[str, dict[str, float]] = defaultdict(lambda: {"in": 0.0, "out": 0.0})
    for movement in movements:
        day = day_of(movement["created_at"])
        if day >= first:
            totals[day.isoformat()][movement["direction"]] += float(movement["quantity"])
    points = []
    for offset in range(days):
        key = (first + timedelta(days=offset)).isoformat()
        points.append({"date": key, "in": totals[key]["in"], "out": totals[key]["out"]})
    return points


async def trend_movements(
    user: AuthenticatedUser, days: int = TREND_DAYS, location_id: str | None = None
) -> list[dict]:
    """Every non-transfer movement of the last `days` days. Every page is read: one capped read (PostgREST returns at
    most 1000 rows, or only the request's page when the route is paginated) would make a busy dealer's trend silently
    wrong."""
    last = today()
    rows = await repo.fetch_all_movements(
        user.access_token,
        since=day_start(last - timedelta(days=days - 1)),
        before=day_start(last + timedelta(days=1)),
        columns="product_id,direction,quantity,created_at,source",
        location_id=location_id,
    )
    return [row for row in rows if row["source"] != "TRANSFER"]


async def build_dashboard(user: AuthenticatedUser, location_id: str | None = None, unit: str | None = None) -> dict:
    """The totals, recent activity, alerts and trend of every place, or of one. The trend counts one unit."""
    token = user.access_token
    # Eight reads in parallel; asyncio.gather is typed only up to six awaitables, so the results are named and typed
    # one by one below.
    results = await asyncio.gather(
        repo.fetch_products(token, include_inactive=False, paged=False),
        repo.fetch_all_locations(token),
        repo.fetch_movements(token, location_id=location_id, limit=RECENT),
        repo.fetch_movements(token, location_id=location_id, sources=["MANUAL_ADJUSTMENT"], limit=RECENT_SHORT),
        # A restock is stock arriving, by hand or from a received purchase (SRDS §24 RESTOCK and PURCHASE).
        repo.fetch_movements(token, location_id=location_id, sources=["RESTOCK", "PURCHASE"], limit=RECENT_SHORT),
        repo.fetch_purchases(token, limit=RECENT_SHORT if location_id is None else PURCHASES_SEARCHED),
        trend_movements(user, location_id=location_id),
        repo.count_sync_failures(token),
    )
    rows = cast(list[dict], results[0])
    locations = cast(list[dict], results[1])
    recent = cast(list[dict], results[2])
    adjustments = cast(list[dict], results[3])
    restocks = cast(list[dict], results[4])
    purchases = cast(list[dict], results[5])
    trend_rows = cast(list[dict], results[6])
    sync_failures = cast(int, results[7])
    default_id = next((place["id"] for place in locations if place["is_default"]), None)
    views = [product_view(row, default_id) for row in rows]
    alerts = alerts_for(views, locations, location_id)
    held = [
        (v, sum(float(s["quantity"]) for s in v["stock"] if location_id in (None, s["location_id"]))) for v in views
    ]
    units, chosen = unit_choice(views, unit)
    of_unit = {v["id"] for v in views if v["unit"] == chosen}
    if location_id:
        purchases = [p for p in purchases if any(i["location_id"] == location_id for i in p.get("items") or [])]
    return {
        "totals": {
            "products": len(views),
            "stock_by_unit": by_unit((v["unit"], quantity) for v, quantity in held),
            "low_stock": sum(1 for a in alerts if a["status"] == "low_stock"),
            "out_of_stock": sum(1 for a in alerts if a["status"] == "out_of_stock"),
            "inventory_value": round(
                sum(quantity * float(v["cost_price"]) for v, quantity in held if v.get("cost_price") is not None), 2
            ),
        },
        "recent_movements": recent,
        "recent_adjustments": adjustments,
        "recent_restocks": restocks,
        "recent_purchases": purchases[:RECENT_SHORT],
        "alerts": alerts,
        "units": units,
        "unit": chosen,
        "trend": daily_trend([row for row in trend_rows if row["product_id"] in of_unit]),
        # Dispatch events the IMS could not apply (SRDS §53.39): the dealer retries them from the sync panel.
        "sync_failures": sync_failures,
    }


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: the dealer's inventory dashboard, over every place or one, its trend in one unit.
@router.get("/dashboard", response_model=Dashboard)
async def get_dashboard(
    location_id: UUID | None = None, unit: str | None = None, user: AuthenticatedUser = Depends(require_dealer)
) -> dict:
    return await build_dashboard(user, str(location_id) if location_id else None, unit)
