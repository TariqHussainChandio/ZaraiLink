"""Goods moving between the dealer's places (D30 W4): sent, on the way, then received with any shortage recorded as a
loss. Every change goes through the database functions in 20261229160000_inventory_movement_control.sql.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.common.pagination import Page, paginate
from app.inventory import repository as repo
from app.inventory.errors import stock_errors
from app.inventory.idempotent import idempotency_key, run_once
from app.inventory.schemas import ReceiveInput, Transfer, TransferInput

TRANSFERS = "inventory_transfers"

router = APIRouter()


# --- service ----------------------------------------------------------------------------------------------------------


# One of the dealer's transfers, or 404.
async def fetch_transfer(user: AuthenticatedUser, transfer_id: str) -> dict:
    row = await repo.fetch_with_lines(user.access_token, TRANSFERS, repo.TRANSFER_SELECT, transfer_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Transfer not found")
    return row


# Takes the goods out of the first place; they are on the way until received.
async def send(user: AuthenticatedUser, request: TransferInput) -> dict:
    with stock_errors():
        transfer_id = await repo.call_stock_function(
            user.access_token,
            "send_transfer",
            {
                "p_from_location_id": request.from_location_id,
                "p_to_location_id": request.to_location_id,
                "p_lines": [line.model_dump() for line in request.lines],
                "p_vehicle": request.vehicle,
            },
        )
    return await fetch_transfer(user, str(transfer_id))


# Puts what arrived into the second place and records what is missing as a loss.
async def receive(user: AuthenticatedUser, transfer_id: str, request: ReceiveInput) -> dict:
    with stock_errors():
        await repo.call_stock_function(
            user.access_token,
            "receive_transfer",
            {
                "p_transfer_id": transfer_id,
                "p_lines": [line.model_dump() for line in request.lines],
                "p_shortage_reason": request.shortage_reason,
            },
        )
    return await fetch_transfer(user, transfer_id)


# Calls back goods that have not arrived.
async def cancel(user: AuthenticatedUser, transfer_id: str) -> dict:
    with stock_errors():
        await repo.call_stock_function(user.access_token, "cancel_transfer", {"p_transfer_id": transfer_id})
    return await fetch_transfer(user, transfer_id)


# --- routes -----------------------------------------------------------------------------------------------------------


# GET: transfers, newest first (status=sent for goods on the way).
@router.get("/transfers", response_model=list[Transfer])
async def get_transfers(
    status: Literal["sent", "received", "cancelled"] | None = None,
    user: AuthenticatedUser = Depends(require_dealer),
    page: Page = Depends(paginate),
) -> list[dict]:
    return page.finish(await repo.fetch_transfers(user.access_token, status))


# GET: one transfer.
@router.get("/transfers/{transfer_id}", response_model=Transfer)
async def get_transfer(transfer_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await fetch_transfer(user, transfer_id)


# POST: sends goods (once per Idempotency-Key).
@router.post("/transfers", response_model=Transfer, status_code=201)
async def post_transfer(
    request: TransferInput,
    user: AuthenticatedUser = Depends(require_dealer),
    key: str | None = Depends(idempotency_key),
) -> dict:
    return await run_once(user, key, "inventory.transfer", request, 201, lambda: send(user, request))


# POST: receives goods; the database refuses a second receipt.
@router.post("/transfers/{transfer_id}/receive", response_model=Transfer)
async def post_receive(
    transfer_id: str, request: ReceiveInput, user: AuthenticatedUser = Depends(require_dealer)
) -> dict:
    return await receive(user, transfer_id, request)


# POST: calls back goods still on the way.
@router.post("/transfers/{transfer_id}/cancel", response_model=Transfer)
async def post_cancel(transfer_id: str, user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await cancel(user, transfer_id)
