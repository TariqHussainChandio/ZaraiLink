"""Stock counts (D30 W4): the dealer counts a place, product by product, and posting writes each difference as an
adjustment. Nothing changes before posting, and goods sold while counting stay sold (the database functions).
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.common.pagination import Page, paginate
from app.inventory import repository as repo
from app.inventory.errors import stock_errors
from app.inventory.schemas import CountInput, CountLineInput, CountPosted, StockCount

COUNTS = "inventory_counts"

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


# One of the dealer's counts, or 404.
async def fetch_count(user: AuthenticatedUser, count_id: str) -> dict:
    row = await repo.fetch_with_lines(user.access_token, COUNTS, repo.COUNT_SELECT, count_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Count not found")
    return row


# The open count of a place, started if there is none.
async def start(user: AuthenticatedUser, location_id: str) -> dict:
    with stock_errors():
        count_id = await repo.call_stock_function(user.access_token, "start_count", {"p_location_id": location_id})
    return await fetch_count(user, str(count_id))


# Records what was counted for one product.
async def save_line(user: AuthenticatedUser, count_id: str, product_id: str, counted: float | None) -> dict:
    with stock_errors():
        await repo.call_stock_function(
            user.access_token,
            "save_count_line",
            {"p_count_id": count_id, "p_product_id": product_id, "p_counted": counted},
        )
    return await fetch_count(user, count_id)


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: counts, newest first (status=open for unfinished ones).
@router.get("/counts", response_model=list[StockCount])
async def get_counts(
    status: Literal["open", "posted", "cancelled"] | None = None,
    user: AuthenticatedUser = Depends(require_dealer),
    page: Page = Depends(paginate),
) -> list[dict]:
    return page.finish(await repo.fetch_counts(user.access_token, status))


# GET: one count.
@router.get("/counts/{count_id}", response_model=StockCount)
async def get_count(count_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await fetch_count(user, count_id)


# POST: starts the count of a place, or returns the one already open.
@router.post("/counts", response_model=StockCount, status_code=201)
async def post_count_start(request: CountInput, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await start(user, request.location_id)


# PUT: what was counted for one product.
@router.put("/counts/{count_id}/lines/{product_id}", response_model=StockCount)
async def put_count_line(
    count_id: str, product_id: str, request: CountLineInput, user: AuthenticatedUser = Depends(require_dealer)
) -> dict:
    return await save_line(user, count_id, product_id, request.counted)


# POST: writes the differences and closes the count.
@router.post("/counts/{count_id}/post", response_model=CountPosted)
async def post_count(count_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    with stock_errors():
        corrected = await repo.call_stock_function(user.access_token, "post_count", {"p_count_id": count_id})
    return {"corrected": corrected}


# POST: drops the count without changing any stock.
@router.post("/counts/{count_id}/cancel", status_code=204)
async def post_count_cancel(count_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> None:
    with stock_errors():
        await repo.call_stock_function(user.access_token, "cancel_count", {"p_count_id": count_id})
