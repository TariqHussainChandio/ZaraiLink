"""transfers.py, counts.py and reservations.py (D30 W4): what reaches the database functions, their errors, and which
places an order can be sent from. The functions themselves are proved in pgTAP and in the smoke tests."""

from unittest.mock import patch

import pytest
from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser
from app.common.errors import AppHTTPException
from app.inventory import reservations, transfers
from app.inventory.schemas import ReceiveInput, TransferInput

DEALER = AuthenticatedUser(id="dealer-1", email="d@x.com", role="dealer", access_token="tok")
REPO = "app.inventory.repository"
SEND = TransferInput(from_location_id="a", to_location_id="b", lines=[{"product_id": "p", "quantity": 5}])


@pytest.mark.asyncio
async def test_sending_passes_the_lines_and_returns_the_transfer():
    row = {"id": "t1"}
    with (
        patch(f"{REPO}.call_stock_function", return_value="t1") as call,
        patch(f"{REPO}.fetch_with_lines", return_value=row),
    ):
        assert await transfers.send(DEALER, SEND) == row
    assert call.call_args.args[1:] == (
        "send_transfer",
        {
            "p_from_location_id": "a",
            "p_to_location_id": "b",
            "p_lines": [{"product_id": "p", "quantity": 5}],
            "p_vehicle": None,
        },
    )


@pytest.mark.asyncio
async def test_a_transfer_shortage_is_422_insufficient_stock():
    shortage = APIError({"code": "P0001", "message": "Only 2 in stock"})
    with patch(f"{REPO}.call_stock_function", side_effect=shortage), pytest.raises(AppHTTPException) as caught:
        await transfers.send(DEALER, SEND)
    assert (caught.value.status_code, caught.value.code) == (422, "insufficient_stock")


@pytest.mark.asyncio
async def test_receiving_nothing_of_a_line_is_accepted():
    request = ReceiveInput(lines=[{"product_id": "p", "quantity": 0}], shortage_reason="Lost")
    with (
        patch(f"{REPO}.call_stock_function") as call,
        patch(f"{REPO}.fetch_with_lines", return_value={"id": "t1"}),
    ):
        await transfers.receive(DEALER, "t1", request)
    assert call.call_args.args[2]["p_lines"] == [{"product_id": "p", "quantity": 0}]


def _order(seller: str = DEALER.id, status: str = "ready") -> dict:
    line = {"quantity": 12, "listing": {"inventory_product_id": "urea"}}
    return {"id": "o1", "seller_id": seller, "status": status, "items": [line]}


@pytest.mark.asyncio
async def test_another_sellers_order_has_no_sources():
    with patch(f"{REPO}.fetch_order_goods", return_value=_order(seller="someone")), pytest.raises(HTTPException) as no:
        await reservations.dispatch_sources(DEALER, "o1")
    assert no.value.status_code == 404


@pytest.mark.asyncio
async def test_the_places_with_enough_come_first_and_the_default_place_keeps_what_it_owes():
    places = [
        {"id": "shop", "name": "Shop", "city": "Sukkur", "is_default": True},
        {"id": "godown", "name": "Godown", "city": None, "is_default": False},
    ]
    stock = [
        {"product_id": "urea", "location_id": "shop", "quantity": 15},
        {"product_id": "urea", "location_id": "godown", "quantity": 40},
    ]
    # 5 bags of an order already dispatched and not yet applied are still owed by the shop.
    kept = [{"product_id": "urea", "order_id": "o0", "status": "dispatched", "quantity": 5}]
    with (
        patch(f"{REPO}.fetch_order_goods", return_value=_order()),
        patch(f"{REPO}.fetch_reservations", return_value=kept),
        patch(f"{REPO}.fetch_open_places", return_value=places),
        patch(f"{REPO}.fetch_product_names", return_value=[{"id": "urea", "name": "Urea", "unit": "bag"}]),
        patch(f"{REPO}.fetch_stock_of", return_value=stock),
    ):
        sources = await reservations.dispatch_sources(DEALER, "o1")
    assert [(s["location_id"], s["enough"], s["lines"][0]["available"]) for s in sources] == [
        ("godown", True, 40),
        ("shop", False, 10),
    ]
