"""The simulated payment gateway (wallets and card) across the order cycle, on the real stack: a real API process, the
local Supabase database, a buyer, a seller and a stranger. Proves the allowed path and every refused one (rule 4)."""

from __future__ import annotations

import time

from checkout_bodies import COLLECT
from order_moves import move_body, walk

GOOD_WALLET = "0300 1234500"
GOOD_CARD = {"card_number": "4242 4242 4242 4242", "expiry": "12/39", "cvc": "123"}
OTP = "123456"


def _place_order(world, api_client) -> str:
    checkout = api_client(
        "POST",
        "/api/v1/orders/checkout",
        world.buyer.token,
        json={**COLLECT, "cart_items": [{"listing_id": world.farmer_listing_id, "quantity": 1}]},
    )
    assert checkout.status_code == 200, checkout.text
    return checkout.json()[0]["id"]


def _open_payment(world, api_client, order_id: str, method: str) -> dict:
    response = api_client("POST", "/api/v1/payments", world.buyer.token, json={"order_id": order_id, "method": method})
    assert response.status_code == 200, response.text
    return response.json()


def _order_status(world, api_client, order_id: str) -> str:
    return api_client("GET", f"/api/v1/orders/{order_id}", world.buyer.token).json()["status"]


def _pay(world, api_client, payment_id: str, body: dict, otp: str = OTP):
    started = api_client("POST", f"/api/v1/payments/{payment_id}/sandbox/start", world.buyer.token, json=body)
    assert started.status_code == 200, started.text
    return api_client("POST", f"/api/v1/payments/{payment_id}/sandbox/confirm", world.buyer.token, json={"otp": otp})


def test_wallet_payment_through_to_a_refund_record(world, api_client):
    order_id = _place_order(world, api_client)
    payment = _open_payment(world, api_client, order_id, "jazzcash")
    pid = payment["id"]
    assert payment["provider"] == "sandbox"
    assert payment["status"] == "pending"

    # nobody but the buyer drives the gateway: the seller and a stranger are refused, and the seller cannot decide it
    for actor in (world.farmer, world.buyer2):
        refused = api_client("POST", f"/api/v1/payments/{pid}/sandbox/start", actor.token, json={"mobile": GOOD_WALLET})
        assert refused.status_code == 404, refused.text
    assert api_client("PATCH", f"/api/v1/payments/{pid}/received", world.farmer.token).status_code == 409
    # seller accepts first: the unpaid order cannot be accepted
    unpaid = api_client("PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json={"to": "confirmed"})
    assert unpaid.status_code >= 400, unpaid.text

    # a bad number is refused before any code is sent, and a wrong code changes nothing
    bad = api_client("POST", f"/api/v1/payments/{pid}/sandbox/start", world.buyer.token, json={"mobile": "12345"})
    assert bad.status_code == 422
    started = api_client(
        "POST", f"/api/v1/payments/{pid}/sandbox/start", world.buyer.token, json={"mobile": GOOD_WALLET}
    )
    assert started.status_code == 200, started.text
    assert started.json()["payment"]["status"] == "processing"
    assert started.json()["sent_to"].endswith("4500")
    wrong = api_client("POST", f"/api/v1/payments/{pid}/sandbox/confirm", world.buyer.token, json={"otp": "000000"})
    assert wrong.status_code == 422

    paid = api_client("POST", f"/api/v1/payments/{pid}/sandbox/confirm", world.buyer.token, json={"otp": OTP})
    assert paid.status_code == 200, paid.text
    assert paid.json()["status"] == "successful"
    assert paid.json()["provider_transaction_ref"].startswith("TXN")
    # a settled payment cannot be confirmed again
    assert (
        api_client("POST", f"/api/v1/payments/{pid}/sandbox/confirm", world.buyer.token, json={"otp": OTP}).status_code
        == 409
    )

    # the events keep the last four digits and never the number or the code (BR-14)
    events = api_client("GET", f"/api/v1/payments/{pid}/transactions", world.buyer.token).json()
    kinds = {event["event_type"] for event in events}
    assert {"sandbox_authorised", "sandbox_captured"} <= kinds
    assert "manual_confirmation" not in kinds
    assert GOOD_WALLET.replace(" ", "") not in str(events)
    assert OTP not in str(events)

    # the seller now accepts, and the buyer cancelling the confirmed order records the refund
    accepted = api_client("PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json={"to": "confirmed"})
    assert accepted.status_code == 204, accepted.text
    cancelled = api_client("PATCH", f"/api/v1/orders/{order_id}/status", world.buyer.token, json=move_body("cancelled"))
    assert cancelled.status_code == 204, cancelled.text
    assert api_client("GET", f"/api/v1/payments/{pid}", world.buyer.token).json()["status"] == "refunded"


def test_card_decline_then_retry_with_another_method(world, api_client):
    order_id = _place_order(world, api_client)
    first = _open_payment(world, api_client, order_id, "card")
    declined = _pay(world, api_client, first["id"], {**GOOD_CARD, "card_number": "4000 0000 0000 0002"})
    assert declined.status_code == 200
    assert declined.json()["status"] == "failed"
    assert _order_status(world, api_client, order_id) == "pending"

    # a new payment is allowed after a decline; this one is paid and the seller accepts
    second = _open_payment(world, api_client, order_id, "easypaisa")
    # while the retry is unpaid the order still cannot be accepted
    assert (
        api_client(
            "PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json={"to": "confirmed"}
        ).status_code
        >= 400
    )
    paid = _pay(world, api_client, second["id"], {"mobile": "03451234500"})
    assert paid.json()["status"] == "successful"
    assert (
        api_client(
            "PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json={"to": "confirmed"}
        ).status_code
        == 204
    )


def test_insufficient_funds_and_a_card_that_does_not_validate(world, api_client):
    order_id = _place_order(world, api_client)
    payment = _open_payment(world, api_client, order_id, "card")
    for body in (
        {**GOOD_CARD, "card_number": "4242 4242 4242 4241"},
        {**GOOD_CARD, "expiry": "01/20"},
        {**GOOD_CARD, "cvc": "12"},
    ):
        refused = api_client("POST", f"/api/v1/payments/{payment['id']}/sandbox/start", world.buyer.token, json=body)
        assert refused.status_code == 422, refused.text
    result = _pay(world, api_client, payment["id"], {**GOOD_CARD, "card_number": "4000 0000 0000 9995"})
    assert result.json()["status"] == "failed"
    reasons = [
        event["payload"].get("reason")
        for event in api_client("GET", f"/api/v1/payments/{payment['id']}/transactions", world.buyer.token).json()
        if event["event_type"] == "sandbox_declined"
    ]
    assert reasons == ["insufficient_funds"]


def test_gateway_that_does_not_answer_settles_when_checked_again(world, api_client):
    order_id = _place_order(world, api_client)
    payment = _open_payment(world, api_client, order_id, "jazzcash")
    pending = _pay(world, api_client, payment["id"], {"mobile": "0300 1234502"})
    assert pending.status_code == 200
    assert pending.json()["status"] == "processing"
    # too soon: still waiting
    soon = api_client("POST", f"/api/v1/payments/{payment['id']}/sandbox/check", world.buyer.token)
    assert soon.json()["status"] == "processing"
    time.sleep(9)
    later = api_client("POST", f"/api/v1/payments/{payment['id']}/sandbox/check", world.buyer.token)
    assert later.json()["status"] == "successful"


def test_rejected_order_cancels_its_open_payment(world, api_client):
    order_id = _place_order(world, api_client)
    payment = _open_payment(world, api_client, order_id, "easypaisa")
    rejected = api_client("PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json=move_body("rejected"))
    assert rejected.status_code == 204, rejected.text
    assert api_client("GET", f"/api/v1/payments/{payment['id']}", world.buyer.token).json()["status"] == "cancelled"


def test_cash_on_delivery_does_not_use_the_gateway(world, api_client):
    order_id = _place_order(world, api_client)
    payment = _open_payment(world, api_client, order_id, "cod")
    assert payment["provider"] == "manual"
    refused = api_client(
        "POST", f"/api/v1/payments/{payment['id']}/sandbox/start", world.buyer.token, json={"mobile": GOOD_WALLET}
    )
    assert refused.status_code == 409
    # the cash is received once the goods are with the buyer, not before (D24)
    received = f"/api/v1/payments/{payment['id']}/received"
    assert api_client("PATCH", received, world.farmer.token).status_code == 409
    walk(api_client, order_id, world.farmer.token, world.buyer.token, to="dispatched")
    handed = api_client(
        "PATCH",
        f"/api/v1/orders/{order_id}/status",
        world.farmer.token,
        json={"to": "delivered", "cash_collected": False},
    )
    assert handed.status_code == 204, handed.text
    assert api_client("PATCH", received, world.farmer.token).status_code == 200
