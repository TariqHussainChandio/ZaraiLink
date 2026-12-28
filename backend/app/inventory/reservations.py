"""Goods kept for orders, and the place an order can be sent from (D30 W4). Both are shown to the dealer only; nothing
here blocks a buyer's checkout.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.common.pagination import Page, page_range, paginate
from app.inventory import repository as repo
from app.inventory.errors import stock_errors
from app.inventory.schemas import DispatchSource, Reservation

# The order statuses whose goods are kept aside but have not left.
_ACCEPTED = frozenset({"confirmed", "processing", "ready"})

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


# For each open place: what this order needs from it and what is there, the places that have enough first.
async def dispatch_sources(user: AuthenticatedUser, order_id: str) -> list[dict]:
    order = await repo.fetch_order_goods(user.access_token, order_id)
    if order is None or order["seller_id"] != user.id:
        raise HTTPException(status_code=404, detail="Order not found")

    needed: dict[str, float] = {}
    for item in order["items"]:
        product_id = (item.get("listing") or {}).get("inventory_product_id")
        if product_id:
            needed[product_id] = needed.get(product_id, 0) + item["quantity"]
    if not needed or order["status"] not in _ACCEPTED:
        return []

    ids = sorted(needed)
    with stock_errors():
        kept = await repo.fetch_reservations(user.access_token)
    places = await repo.fetch_open_places(user.access_token)
    products = {row["id"]: row for row in await repo.fetch_product_names(user.access_token, ids)}
    stock = {
        (row["product_id"], row["location_id"]): row["quantity"]
        for row in await repo.fetch_stock_of(user.access_token, ids)
    }
    # Dispatched orders the inventory has not applied yet still owe the default place (the database checks the same).
    owed: dict[str, float] = {}
    for row in kept:
        if row["status"] not in _ACCEPTED:
            owed[row["product_id"]] = owed.get(row["product_id"], 0) + row["quantity"]

    sources = []
    for place in places:
        lines = []
        for product_id in ids:
            there = stock.get((product_id, place["id"]), 0)
            if place["is_default"]:
                there = max(there - owed.get(product_id, 0), 0)
            lines.append(
                {
                    "product_id": product_id,
                    "name": products[product_id]["name"],
                    "unit": products[product_id]["unit"],
                    "needed": needed[product_id],
                    "available": there,
                }
            )
        sources.append(
            {
                "location_id": place["id"],
                "name": place["name"],
                "city": place.get("city"),
                "is_default": place["is_default"],
                "enough": all(line["available"] >= line["needed"] for line in lines),
                "lines": lines,
            }
        )
    sources.sort(key=lambda source: not source["enough"])
    return sources


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: goods kept for orders, by product and order.
@router.get("/reservations", response_model=list[Reservation])
async def get_reservations(
    user: AuthenticatedUser = Depends(require_dealer), page: Page = Depends(paginate)
) -> list[dict]:
    with stock_errors():
        rows = await repo.fetch_reservations(user.access_token)
    start, end = page_range()
    return page.finish(rows[start : end + 1])


# GET: the places an order could be sent from.
@router.get("/orders/{order_id}/sources", response_model=list[DispatchSource])
async def get_dispatch_sources(order_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> list[dict]:
    return await dispatch_sources(user, order_id)
