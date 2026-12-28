"""Lots and their expiry dates (D30 W5). A lot is made when goods are received with a lot number or an expiry date
(20261229180000_inventory_batches.sql); sales take the lot that expires first, and an expired lot is never sold.
"""

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.common.pagination import Page, paginate
from app.inventory import repository as repo
from app.inventory.days import today
from app.inventory.errors import stock_errors
from app.inventory.schemas import Batch, BatchRemoved, RemoveExpiredInput

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


# The dated lots still in stock that expire within the given days, expired ones included, soonest first.
async def expiring(user: AuthenticatedUser, within_days: int) -> list[dict]:
    day = today()
    rows = await repo.fetch_dated_lot_stock(user.access_token, (day + timedelta(days=within_days)).isoformat())
    lots = [
        {
            "batch_id": row["batch_id"],
            "product_id": row["batch"]["product_id"],
            "product_name": row["batch"]["product"]["name"],
            "unit": row["batch"]["product"]["unit"],
            "location_id": row["location_id"],
            "location_name": row["location"]["name"],
            "lot_number": row["batch"]["lot_number"],
            "expiry_date": row["batch"]["expiry_date"],
            "days_left": (date.fromisoformat(row["batch"]["expiry_date"]) - day).days,
            "quantity": row["quantity"],
        }
        for row in rows
    ]
    return sorted(lots, key=lambda lot: (lot["expiry_date"], lot["product_name"], lot["location_name"]))


# Writes off an expired lot at one place; the database refuses a lot that has not expired.
async def remove(user: AuthenticatedUser, batch_id: str, location_id: str) -> dict:
    with stock_errors():
        movement_id = await repo.call_stock_function(
            user.access_token, "remove_expired_stock", {"p_batch_id": batch_id, "p_location_id": location_id}
        )
    return {"movement_id": str(movement_id)}


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: lots expiring within `within_days`, the expired ones included.
@router.get("/batches", response_model=list[Batch])
async def get_batches(
    within_days: Annotated[int, Query(ge=0, le=3650)] = 90,
    user: AuthenticatedUser = Depends(require_dealer),
    page: Page = Depends(paginate),
) -> list[dict]:
    lots = await expiring(user, within_days)
    return page.finish(lots[page.offset : page.offset + page.limit])


# POST: removes an expired lot's goods from a place. A second call finds none left, so it needs no idempotency key.
@router.post("/batches/{batch_id}/remove", response_model=BatchRemoved, status_code=201)
async def post_remove(
    batch_id: str, request: RemoveExpiredInput, user: AuthenticatedUser = Depends(require_dealer)
) -> dict:
    return await remove(user, batch_id, request.location_id)
