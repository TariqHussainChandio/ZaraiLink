"""Lots, part receipts and supplier returns (D30 W5): what the API asks the database to do, and what it answers when
the database refuses. The rules themselves are proven in 20261229180000_inventory_batches.test.sql."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from postgrest.exceptions import APIError
from pydantic import ValidationError

from app.auth.dependencies import AuthenticatedUser
from app.common.errors import AppHTTPException
from app.inventory import batches, purchasing
from app.inventory.days import today
from app.inventory.schemas import ReceiptInput, SupplierReturnInput

DEALER = AuthenticatedUser(id="dealer-1", email="d@x.com", role="dealer", access_token="tok")
REPO = "app.inventory.repository"
LINE = {"item_id": "i1", "quantity": 4, "location_id": None, "lot_number": "L1", "expiry_date": None}


def _lot(batch: str, days: int, name: str = "Urea") -> dict:
    return {
        "batch_id": batch,
        "location_id": "shop",
        "quantity": 3,
        "location": {"name": "Shop"},
        "batch": {
            "product_id": "p1",
            "lot_number": batch,
            "expiry_date": (today() + timedelta(days=days)).isoformat(),
            "product": {"name": name, "unit": "bag"},
        },
    }


@pytest.mark.asyncio
async def test_lots_come_back_soonest_first_with_the_days_they_have_left():
    with patch(f"{REPO}.fetch_dated_lot_stock", return_value=[_lot("late", 40), _lot("gone", -2)]) as read:
        lots = await batches.expiring(DEALER, 90)
    assert [(lot["batch_id"], lot["days_left"]) for lot in lots] == [("gone", -2), ("late", 40)]
    assert read.call_args.args == ("tok", (today() + timedelta(days=90)).isoformat())


@pytest.mark.asyncio
async def test_a_lot_that_has_not_expired_cannot_be_removed():
    refusal = APIError({"code": "22023", "message": "This lot has not expired"})
    with patch(f"{REPO}.call_stock_function", side_effect=refusal), pytest.raises(AppHTTPException) as caught:
        await batches.remove(DEALER, "b1", "shop")
    assert (caught.value.status_code, caught.value.detail) == (422, "This lot has not expired")


def _purchases(*statuses: str):
    return patch(f"{REPO}.fetch_purchase", side_effect=[{"id": "po1", "status": s, "items": []} for s in statuses])


@pytest.fixture(autouse=True)
def no_returns():
    with patch(f"{REPO}.fetch_supplier_returns", return_value=[]):
        yield


@pytest.mark.asyncio
async def test_part_of_a_purchase_is_received_with_its_lines():
    with _purchases("part_received", "part_received"), patch(f"{REPO}.call_stock_function") as call:
        await purchasing.receive_purchase(DEALER, "po1", [LINE])
    assert call.call_args.args == ("tok", "receive_purchase_lines", {"p_purchase_id": "po1", "p_lines": [LINE]})


@pytest.mark.asyncio
async def test_more_than_is_due_is_the_dealers_to_correct():
    refusal = APIError({"code": "22023", "message": "Only 6 is still due on this line"})
    with (
        _purchases("part_received", "part_received"),
        patch(f"{REPO}.call_stock_function", side_effect=refusal),
        pytest.raises(AppHTTPException) as caught,
    ):
        await purchasing.receive_purchase(DEALER, "po1", [LINE])
    assert (caught.value.status_code, caught.value.code) == (422, "validation_failed")


@pytest.mark.asyncio
async def test_only_a_part_received_purchase_is_closed():
    with _purchases("draft"), patch(f"{REPO}.call_stock_function") as call, pytest.raises(AppHTTPException) as caught:
        await purchasing.close_purchase(DEALER, "po1")
    assert caught.value.status_code == 409
    call.assert_not_called()


@pytest.mark.asyncio
async def test_a_return_passes_the_place_amount_and_reason():
    request = SupplierReturnInput(product_id="p1", location_id="shop", quantity=2, reason="torn bags")
    with _purchases("received", "received"), patch(f"{REPO}.call_stock_function") as call:
        await purchasing.return_goods(DEALER, "po1", request)
    assert call.call_args.args[1:] == (
        "return_to_supplier",
        {
            "p_purchase_id": "po1",
            "p_product_id": "p1",
            "p_location_id": "shop",
            "p_quantity": 2,
            "p_reason": "torn bags",
        },
    )


def test_a_receipt_needs_lines_and_takes_no_unknown_field():
    with pytest.raises(ValidationError):
        ReceiptInput(lines=[])
    with pytest.raises(ValidationError):
        ReceiptInput(lines=[{"item_id": "i1", "quantity": 1, "price": 2}])
    with pytest.raises(ValidationError):
        SupplierReturnInput(product_id="p1", location_id="shop", quantity=1, reason="")
