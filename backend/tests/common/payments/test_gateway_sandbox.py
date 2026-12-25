"""The simulated gateway's rules (pure functions) and the service's switch and seller guards."""

from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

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
async def test_a_seller_cannot_mark_a_gateway_payment_received_or_failed():
    seller = AuthenticatedUser(id="s-1", email="s@x.com", role="dealer", access_token="tok2")
    order = {"id": "o-1", "buyer_id": BUYER.id, "seller_id": seller.id, "status": "pending", "total": 10}
    payment = {"id": "p-1", "order_id": "o-1", "method": "card", "provider": "sandbox", "status": "processing"}
    with (
        patch("app.common.payments.service.repo.fetch_payment_by_id", return_value=payment),
        patch("app.common.payments.service.repo.get_order_for_payment", return_value=order),
    ):
        with pytest.raises(HTTPException) as received:
            await service.mark_payment_received(seller, "p-1")
        with pytest.raises(HTTPException) as failed:
            await service.mark_payment_failed(seller, "p-1", None)
    assert received.value.status_code == 409
    assert failed.value.status_code == 409


def test_methods_offered_follow_the_payments_mode(monkeypatch):
    from types import SimpleNamespace

    from app.common.payments import service

    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="off"))
    assert service.offered_methods() == ["cod"]
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(payments_mode="sandbox"))
    assert service.offered_methods() == ["cod", "jazzcash", "easypaisa", "card"]
