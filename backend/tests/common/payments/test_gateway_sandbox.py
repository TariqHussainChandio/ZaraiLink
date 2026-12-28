"""The simulated gateway's rules (pure functions) and the service's switch and seller guards."""

from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException

from app.auth.dependencies import AuthenticatedUser
from app.common.payments import service
from app.common.payments.gateways import sandbox

CARD = {"card_number": "4242 4242 4242 4242", "expiry": "12/39", "cvc": "123"}
BUYER = AuthenticatedUser(id="buyer-1", email="b@x.com", role="buyer", access_token="tok")


def _wallet(number: str):
    return sandbox.begin("jazzcash", mobile=number, card_number=None, expiry=None, cvc=None)


def _card(**fields):
    return sandbox.begin("card", mobile=None, **{**CARD, **fields})


@pytest.mark.parametrize(
    ("number", "scenario"),
    [
        ("0300 1234500", "success"),
        ("+92 300 1234501", "declined"),
        ("03001234502", "timeout"),
        ("0345-1234599", "success"),
    ],
)
def test_wallet_number_decides_the_outcome(number, scenario):
    assert _wallet(number).scenario == scenario


@pytest.mark.parametrize("number", ["", "12345", "0300123", "02112345678", "not a number"])
def test_wallet_refuses_a_number_that_is_not_a_pakistani_mobile(number):
    with pytest.raises(sandbox.GatewayInputError):
        _wallet(number)


def test_card_numbers_decide_the_outcome_and_only_last4_is_kept():
    assert _card().scenario == "success"
    assert _card().last4 == "4242"
    assert _card(card_number="4000000000000002").scenario == "declined"
    assert _card(card_number="4000 0000 0000 9995").scenario == "insufficient_funds"
    assert "4242424242424242" not in repr(_card())


@pytest.mark.parametrize(
    "bad",
    [
        {"card_number": "4242 4242 4242 4241"},
        {"card_number": "12"},
        {"expiry": "13/30"},
        {"expiry": "1230"},
        {"expiry": "01/20"},
        {"cvc": "12"},
        {"cvc": "abc"},
    ],
)
def test_card_refuses_what_a_form_would(bad):
    with pytest.raises(sandbox.GatewayInputError):
        _card(**bad)


def test_the_current_month_is_not_expired():
    today = date.today()
    sandbox.begin("card", mobile=None, **{**CARD, "expiry": f"{today.month:02d}/{today.year % 100:02d}"})


def test_one_time_code_and_reference():
    assert sandbox.otp_matches("123456")
    assert sandbox.otp_matches(" 123456 ")
    assert not sandbox.otp_matches("123457")
    reference = sandbox.new_reference()
    assert reference.startswith("TXN")
    assert len(reference) == 15
    assert reference[3:].isdigit()


@pytest.mark.asyncio
async def test_the_gateway_steps_answer_404_when_the_mode_is_off(monkeypatch):
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="off"))
    with pytest.raises(HTTPException) as exc:
        await service.sandbox_check(BUYER, "p-1")
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_a_gateway_method_cannot_be_started_when_the_mode_is_off(monkeypatch):
    order = {"id": "o-1", "buyer_id": BUYER.id, "seller_id": "s-1", "status": "pending", "total": 10}
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="off"))
    with (
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=order),
        pytest.raises(HTTPException) as exc,
    ):
        await service.initiate_payment(BUYER, "o-1", "jazzcash")
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_a_seller_cannot_mark_a_gateway_payment_received():
    seller = AuthenticatedUser(id="s-1", email="s@x.com", role="dealer", access_token="tok2")
    order = {"id": "o-1", "buyer_id": BUYER.id, "seller_id": seller.id, "status": "pending", "total": 10}
    payment = {"id": "p-1", "order_id": "o-1", "method": "card", "provider": "sandbox", "status": "processing"}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=order),
        pytest.raises(HTTPException) as received,
    ):
        await service.mark_payment_received(seller, "p-1")
    assert received.value.status_code == 409


def test_methods_offered_follow_the_payments_mode(monkeypatch):
    from types import SimpleNamespace

    from app.common.payments import service

    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="off"))
    assert service.offered_methods() == ["cod"]
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="sandbox"))
    assert service.offered_methods() == ["cod", "jazzcash", "easypaisa", "card"]


# --- O3: wrong codes and changing method -------------------------------------------------------------------------


def _processing_payment():
    payment = {"id": "p-1", "buyer_id": "buyer-1", "provider": "sandbox", "status": "processing"}
    events = [{"event_type": "sandbox_authorised", "payload": {"scenario": "success"}}]
    return (
        patch("app.common.payments.service.get_settings", return_value=SimpleNamespace(payments_mode="sandbox")),
        patch("app.common.payments.service.repo.fetch_payment_by_id", AsyncMock(return_value=payment)),
        patch("app.common.payments.service.repo.fetch_recent_events", AsyncMock(return_value=events)),
    )


@pytest.mark.asyncio
async def test_a_wrong_code_is_counted_and_says_how_many_tries_are_left():
    mode, read, events = _processing_payment()
    with (
        mode,
        read,
        events,
        patch("app.common.payments.service.repo.record_sandbox_wrong_code", AsyncMock(return_value=3)) as count,
        pytest.raises(HTTPException) as refused,
    ):
        await service.sandbox_confirm(BUYER, "p-1", "000000")
    assert refused.value.status_code == 422
    assert "3 tries left" in refused.value.detail
    count.assert_awaited_once_with("p-1", "buyer-1")


@pytest.mark.asyncio
async def test_the_fifth_wrong_code_answers_with_the_failed_payment():
    mode, _, events = _processing_payment()
    open_payment = {"id": "p-1", "buyer_id": "buyer-1", "provider": "sandbox", "status": "processing"}
    read = patch(
        "app.common.payments.service.repo.fetch_payment_by_id",
        AsyncMock(side_effect=[open_payment, {**open_payment, "status": "failed"}]),
    )
    with (
        mode,
        read,
        events,
        patch("app.common.payments.service.repo.record_sandbox_wrong_code", AsyncMock(return_value=0)),
    ):
        assert (await service.sandbox_confirm(BUYER, "p-1", "000000"))["status"] == "failed"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("order", "mode", "status"),
    [
        (None, "sandbox", 404),
        ({"id": "o-1", "buyer_id": "someone-else", "status": "awaiting_payment"}, "sandbox", 404),
        ({"id": "o-1", "buyer_id": "buyer-1", "status": "dispatched"}, "sandbox", 409),
        ({"id": "o-1", "buyer_id": "buyer-1", "status": "awaiting_payment"}, "off", 409),
    ],
)
async def test_the_method_changes_only_on_the_buyers_own_unfulfilled_order(order, mode, status):
    with (
        patch("app.common.payments.service.get_settings", return_value=SimpleNamespace(payments_mode=mode)),
        patch("app.common.payments.service.repo.get_order_for_payment", AsyncMock(return_value=order)),
        patch("app.common.payments.service.repo.change_payment_method", AsyncMock()) as change,
        pytest.raises(HTTPException) as refused,
    ):
        await service.change_payment_method(BUYER, "o-1", "card")
    assert refused.value.status_code == status
    change.assert_not_awaited()
