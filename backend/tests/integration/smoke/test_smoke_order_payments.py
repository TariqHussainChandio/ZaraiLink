"""Plan O3 on the real stack: an online order is the buyer's alone until paid, the method can be changed, and the code
has a limit. Each with the allowed path and the refused one (rule 4)."""

from __future__ import annotations

import subprocess

from checkout_bodies import COLLECT
from conftest import _local_db_container

WALLET = {"mobile": "0300 1234500"}


def _sql(statement: str) -> str:
    done = subprocess.run(
        ["docker", "exec", _local_db_container(), "psql", "-U", "postgres", "-d", "postgres",
         "-v", "ON_ERROR_STOP=1", "-At", "-c", statement],
        capture_output=True,
        text=True,
        timeout=60,
    )  # fmt: skip
    assert done.returncode == 0, done.stderr
    return done.stdout.strip()


def _buy(api_client, world, method: str) -> str:
    checkout = api_client(
        "POST",
        "/api/v1/orders/checkout",
        world.buyer.token,
        json={
            **COLLECT,
            "cart_items": [{"listing_id": world.farmer_listing_id, "quantity": 1}],
            "payment_methods": {world.farmer.id: method},
        },
    )
    assert checkout.status_code == 200, checkout.text
    return checkout.json()[0]["id"]


def _status(api_client, token: str, order_id: str) -> tuple[int, str | None]:
    response = api_client("GET", f"/api/v1/orders/{order_id}", token)
    return response.status_code, response.json().get("status") if response.status_code == 200 else None


def _pay(api_client, world, order_id: str, method: str) -> str:
    opened = api_client("POST", "/api/v1/payments", world.buyer.token, json={"order_id": order_id, "method": method})
    assert opened.status_code == 200, opened.text
    return opened.json()["id"]


def _start(api_client, world, payment_id: str) -> None:
    started = api_client("POST", f"/api/v1/payments/{payment_id}/sandbox/start", world.buyer.token, json=WALLET)
    assert started.status_code == 200, started.text


def _confirm(api_client, token: str, payment_id: str, otp: str = "123456"):
    return api_client("POST", f"/api/v1/payments/{payment_id}/sandbox/confirm", token, json={"otp": otp})


def _seller_sees(api_client, world, order_id: str) -> bool:
    listed = api_client("GET", "/api/v1/orders?as=seller&limit=100", world.farmer.token)
    assert listed.status_code == 200, listed.text
    return order_id in [row["id"] for row in listed.json()]


def _seller_notices(world, order_id: str) -> str:
    return _sql(
        "select coalesce(string_agg(type::text, ','), '') from public.notifications "
        f"where user_id = '{world.farmer.id}' and payload ->> 'order_id' = '{order_id}'"
    )


def test_an_online_order_reaches_the_seller_only_once_paid(world, api_client):
    order_id = _buy(api_client, world, "jazzcash")
    assert _status(api_client, world.buyer.token, order_id) == (200, "awaiting_payment")
    assert _status(api_client, world.farmer.token, order_id) == (404, None)
    assert not _seller_sees(api_client, world, order_id)
    payment_id = _pay(api_client, world, order_id, "jazzcash")
    assert api_client("GET", f"/api/v1/payments/{payment_id}", world.farmer.token).status_code == 404
    assert _seller_notices(world, order_id) == ""

    _start(api_client, world, payment_id)
    paid = _confirm(api_client, world.buyer.token, payment_id)
    assert paid.json()["status"] == "successful", paid.text

    assert _status(api_client, world.farmer.token, order_id) == (200, "pending")
    assert _seller_sees(api_client, world, order_id)
    assert _seller_notices(world, order_id) == "order_new"


def test_cash_orders_go_straight_to_the_seller(world, api_client):
    order_id = _buy(api_client, world, "cod")
    assert _status(api_client, world.farmer.token, order_id) == (200, "pending")
    assert _seller_notices(world, order_id) == "order_new"


def test_only_the_buyer_changes_the_method_and_cash_sends_the_order(world, api_client):
    order_id = _buy(api_client, world, "card")
    first = _pay(api_client, world, order_id, "card")
    for actor in (world.farmer, world.buyer2):
        refused = api_client(
            "POST", "/api/v1/payments/change-method", actor.token, json={"order_id": order_id, "method": "cod"}
        )
        assert refused.status_code == 404, refused.text

    changed = api_client(
        "POST", "/api/v1/payments/change-method", world.buyer.token, json={"order_id": order_id, "method": "cod"}
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["method"] == "cod"
    assert api_client("GET", f"/api/v1/payments/{first}", world.buyer.token).json()["status"] == "cancelled"
    assert _status(api_client, world.farmer.token, order_id) == (200, "pending")


def test_five_wrong_codes_fail_the_payment_and_a_new_one_can_be_opened(world, api_client):
    order_id = _buy(api_client, world, "jazzcash")
    payment_id = _pay(api_client, world, order_id, "jazzcash")
    _start(api_client, world, payment_id)
    assert _confirm(api_client, world.buyer2.token, payment_id, "000000").status_code == 404
    for left in (4, 3):
        wrong = _confirm(api_client, world.buyer.token, payment_id, "000000")
        assert (wrong.status_code, f"{left} tries left" in wrong.text) == (422, True), wrong.text
    _start(api_client, world, payment_id)  # a new code does not give five more
    for _ in range(2):
        assert _confirm(api_client, world.buyer.token, payment_id, "000000").status_code == 422
    last = _confirm(api_client, world.buyer.token, payment_id, "000000")
    assert last.json()["status"] == "failed", last.text
    assert _confirm(api_client, world.buyer.token, payment_id).status_code == 409
    assert _status(api_client, world.buyer.token, order_id) == (200, "awaiting_payment")
    _pay(api_client, world, order_id, "easypaisa")


def test_an_old_code_is_refused_until_a_new_one_is_sent(world, api_client):
    order_id = _buy(api_client, world, "jazzcash")
    payment_id = _pay(api_client, world, order_id, "jazzcash")
    _start(api_client, world, payment_id)
    _sql(
        "update public.payment_transactions set created_at = now() - interval '11 minutes' "
        f"where payment_id = '{payment_id}'"
    )
    late = _confirm(api_client, world.buyer.token, payment_id)
    assert (late.status_code, late.json()["code"]) == (409, "code_expired"), late.text
    _start(api_client, world, payment_id)
    assert _confirm(api_client, world.buyer.token, payment_id).json()["status"] == "successful"


def test_an_unpaid_order_cannot_be_paid_after_30_minutes_and_expires(world, api_client):
    order_id = _buy(api_client, world, "jazzcash")
    payment_id = _pay(api_client, world, order_id, "jazzcash")
    _sql(f"update public.orders set created_at = now() - interval '31 minutes' where id = '{order_id}'")

    refused = api_client("POST", f"/api/v1/payments/{payment_id}/sandbox/start", world.buyer.token, json=WALLET)
    assert refused.status_code == 409, refused.text
    _sql("select public.run_order_deadlines()")
    assert _status(api_client, world.buyer.token, order_id) == (200, "expired")
    assert api_client("GET", f"/api/v1/payments/{payment_id}", world.buyer.token).json()["status"] == "cancelled"
    assert _status(api_client, world.farmer.token, order_id) == (404, None)


def test_an_accepted_order_takes_no_online_method_and_holds_its_stock(world, api_client):
    """Two findings of the O6 verification: a switch to an online payment after the seller accepted left an order nobody
    could finish, and checkout sold stock already promised to an accepted order (D26)."""
    category = api_client("GET", "/api/v1/marketplace/categories", world.farmer.token).json()[0]["id"]
    listing = api_client(
        "POST",
        "/api/v1/marketplace/listings",
        world.farmer.token,
        json={"title": "Last bag", "price": 100, "unit": "bag", "quantity": 1, "category_id": category},
    )
    assert listing.status_code == 200, listing.text
    body = {**COLLECT, "cart_items": [{"listing_id": listing.json()["id"], "quantity": 1}]}
    first = api_client("POST", "/api/v1/orders/checkout", world.buyer.token, json=body)
    assert first.status_code == 200, first.text
    order_id = first.json()[0]["id"]
    accepted = api_client("PATCH", f"/api/v1/orders/{order_id}/status", world.farmer.token, json={"to": "confirmed"})
    assert accepted.status_code == 204, accepted.text

    switched = api_client(
        "POST", "/api/v1/payments/change-method", world.buyer.token, json={"order_id": order_id, "method": "jazzcash"}
    )
    assert switched.status_code in (409, 422), switched.text

    late = api_client("POST", "/api/v1/orders/checkout", world.buyer2.token, json=body)
    assert (late.status_code, late.json()["code"]) == (422, "insufficient_stock"), late.text
