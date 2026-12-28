from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser
from app.common.payments import service
from app.main import app

client = TestClient(app)

BUYER = AuthenticatedUser(id="buyer-1", email="b@x.com", role="buyer", access_token="tok")
SELLER = AuthenticatedUser(id="seller-1", email="s@x.com", role="dealer", access_token="tok2")
STRANGER = AuthenticatedUser(id="stranger-1", email="x@x.com", role="buyer", access_token="tok3")

ORDER = {"id": "order-1", "buyer_id": BUYER.id, "seller_id": SELLER.id, "status": "pending", "total": 999.99}


@pytest.mark.asyncio
async def test_initiate_payment_uses_order_total_never_a_client_supplied_amount():
    # InitiatePaymentRequest (common/payments/schemas.py) has no `amount` field at all — this test
    # additionally confirms the service call actually receives the order's own total.
    with (
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        patch("app.common.payments.service.repo.insert_payment", return_value={"id": "p-1"}) as mock_insert,
    ):
        await service.initiate_payment(BUYER, "order-1", "cod")
    mock_insert.assert_called_once_with(BUYER.access_token, "order-1", BUYER.id, 999.99, "cod")


@pytest.mark.asyncio
async def test_initiate_payment_rejects_a_non_buyer_of_the_order():
    with (
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.initiate_payment(STRANGER, "order-1", "cod")
    assert exc_info.value.status_code == 404


def test_initiate_payment_request_schema_has_no_amount_field():
    from app.common.payments.schemas import InitiatePaymentRequest

    assert "amount" not in InitiatePaymentRequest.model_fields


@pytest.mark.asyncio
async def test_mark_received_rejects_non_seller():
    payment = {"id": "p-1", "order_id": "order-1", "method": "cod", "status": "pending"}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_payment_received(BUYER, "p-1")  # buyer is not the seller
    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_cash_recorded_before_delivery_is_a_clear_refusal():
    payment = {"id": "p-1", "order_id": "order-1", "method": "cod", "status": "pending"}
    refusal = APIError({"message": "Cash on delivery is recorded once delivered", "code": "23514"})
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        patch("app.common.payments.service.repo.update_payment_status", side_effect=refusal),
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_payment_received(SELLER, "p-1")
    assert exc_info.value.status_code == 409


def test_initiate_payment_without_authorization_header_is_rejected():
    response = client.post("/api/v1/payments", json={"order_id": "order-1", "method": "cod"})
    assert response.status_code == 401


ADMIN = AuthenticatedUser(id="admin-1", email="a@x.com", role="admin", access_token="tok4")


@pytest.mark.asyncio
async def test_an_admin_cannot_decide_a_payment_and_nothing_is_written():
    payment = {"id": "p-1", "order_id": "order-1", "method": "cod", "status": "pending"}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        patch("app.common.payments.service.repo.update_payment_status") as mock_update,
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_payment_received(ADMIN, "p-1")
    assert exc_info.value.status_code == 403
    mock_update.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["successful", "failed", "cancelled", "refunded"])
async def test_a_payment_that_is_already_decided_cannot_be_decided_again(status):
    payment = {"id": "p-1", "order_id": "order-1", "method": "cod", "status": status}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=ORDER),
        patch("app.common.payments.service.repo.update_payment_status") as mock_update,
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_payment_received(SELLER, "p-1")
    assert exc_info.value.status_code == 409
    mock_update.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("order_status", ["cancelled", "rejected", "expired"])
async def test_a_payment_on_a_dead_order_cannot_be_decided(order_status):
    payment = {"id": "p-1", "order_id": "order-1", "method": "cod", "status": "pending"}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value={**ORDER, "status": order_status}),
        patch("app.common.payments.service.repo.update_payment_status") as mock_update,
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_payment_received(SELLER, "p-1")
    assert exc_info.value.status_code == 409
    mock_update.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["cancelled", "rejected", "completed", "expired", "payment_failed", "refunded"])
async def test_an_order_that_can_no_longer_be_fulfilled_cannot_be_paid(status):
    with (
        patch("app.common.payments.service.repo.get_order_for_payment", return_value={**ORDER, "status": status}),
        patch("app.common.payments.service.repo.insert_payment") as mock_insert,
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.initiate_payment(BUYER, "order-1", "cod")
    assert exc_info.value.status_code == 409
    mock_insert.assert_not_called()
