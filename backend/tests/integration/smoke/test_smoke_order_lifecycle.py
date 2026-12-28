"""Plan O2 on the real stack: hand-over and receipt, cash, reserved stock and the deadline job, each with the allowed
path and the refused one (rule 4). Real users, a real API process, the local database."""

from __future__ import annotations

import subprocess
from concurrent.futures import ThreadPoolExecutor

import httpx
from checkout_bodies import COLLECT
from conftest import ANON_KEY, LOCAL_URL, _local_db_container
from order_moves import step, walk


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


def _listing(api_client, world, quantity: float) -> str:
    created = api_client(
        "POST",
        "/api/v1/marketplace/listings",
        world.farmer.token,
        json={
            "title": "Lifecycle onions",
            "price": 20.0,
            "unit": "kg",
            "quantity": quantity,
            "category_id": world.category_id,
        },
    )
    assert created.status_code in (200, 201), created.text
    return created.json()["id"]


def _buy(api_client, buyer, listing_id: str, quantity: float = 1) -> str:
    checkout = api_client(
        "POST",
        "/api/v1/orders/checkout",
        buyer.token,
        json={**COLLECT, "cart_items": [{"listing_id": listing_id, "quantity": quantity}]},
    )
    assert checkout.status_code == 200, checkout.text
    return checkout.json()[0]["id"]


def _order(api_client, token: str, order_id: str) -> dict:
    response = api_client("GET", f"/api/v1/orders/{order_id}", token)
    assert response.status_code == 200, response.text
    return response.json()


def _payments(api_client, token: str, order_id: str) -> list[tuple[str, str]]:
    response = api_client("GET", f"/api/v1/payments/by-order/{order_id}", token)
    assert response.status_code == 200, response.text
    body = response.json()
    rows = body if isinstance(body, list) else [body]
    return [(row["method"], row["status"]) for row in rows if row]


def _patch(api_client, token: str, order_id: str, **body) -> httpx.Response:
    return api_client("PATCH", f"/api/v1/orders/{order_id}/status", token, json=body)


def test_only_the_seller_hands_over_and_only_the_buyer_confirms(world, api_client):
    order_id = _buy(api_client, world.buyer, _listing(api_client, world, 10))
    walk(api_client, order_id, world.farmer.token, world.buyer.token, to="dispatched")

    for token in (world.buyer.token, world.buyer2.token):
        assert _patch(api_client, token, order_id, to="delivered", cash_collected=True).status_code in (403, 404)
    for token in (world.farmer.token, world.buyer2.token):
        assert _patch(api_client, token, order_id, to="completed").status_code in (403, 404)
    assert _order(api_client, world.buyer.token, order_id)["status"] == "dispatched"
    assert _payments(api_client, world.buyer.token, order_id) == []

    handed = _patch(api_client, world.farmer.token, order_id, to="delivered", cash_collected=True)
    assert handed.status_code == 204, handed.text
    delivered = _order(api_client, world.buyer.token, order_id)
    assert delivered["status"] == "delivered"
    for stamp in ("delivered_at", "deadline_at", "dispute_until"):
        assert delivered[stamp], stamp
    assert _payments(api_client, world.buyer.token, order_id) == [("cod", "successful")]

    confirmed = _patch(api_client, world.buyer.token, order_id, to="completed")
    assert confirmed.status_code == 204, confirmed.text
    finished = _order(api_client, world.farmer.token, order_id)
    assert (finished["status"], finished["received_at"] is not None) == ("completed", True)


def test_goods_confirmed_before_the_cash_is_recorded_wait_for_it(world, api_client):
    order_id = _buy(api_client, world.buyer, _listing(api_client, world, 10))
    walk(api_client, order_id, world.farmer.token, world.buyer.token, to="dispatched")

    assert _patch(api_client, world.buyer.token, order_id, to="completed").status_code == 204
    waiting = _order(api_client, world.farmer.token, order_id)
    assert (waiting["status"], waiting["received_at"] is not None) == ("delivered", True)
    # twice is refused, and the buyer cannot record the cash themselves
    assert _patch(api_client, world.buyer.token, order_id, to="completed").status_code == 422
    payment = api_client("GET", f"/api/v1/payments/by-order/{order_id}", world.buyer.token).json()
    payment_id = (payment[0] if isinstance(payment, list) else payment)["id"]
    received = f"/api/v1/payments/{payment_id}/received"
    assert api_client("PATCH", received, world.buyer.token).status_code in (403, 404)

    assert api_client("PATCH", received, world.farmer.token).status_code == 200
    assert _order(api_client, world.buyer.token, order_id)["status"] == "completed"


def test_accepted_orders_reserve_the_stock(world, api_client):
    listing_id = _listing(api_client, world, 5)
    first = _buy(api_client, world.buyer, listing_id, 4)
    second = _buy(api_client, world.buyer2, listing_id, 4)

    assert step(api_client, first, "confirmed", world.farmer.token, world.buyer.token).status_code == 204
    refused = step(api_client, second, "confirmed", world.farmer.token, world.buyer2.token)
    assert (refused.status_code, refused.json()["code"]) == (422, "insufficient_stock"), refused.text
    # a new buyer is told at checkout, without ever seeing the figure
    late = api_client(
        "POST",
        "/api/v1/orders/checkout",
        world.buyer2.token,
        json={**COLLECT, "cart_items": [{"listing_id": listing_id, "quantity": 2}]},
    )
    assert late.status_code in (200, 422), late.text
    # cancelling the accepted one frees its stock
    cancelled = step(api_client, first, "cancelled", world.farmer.token, world.buyer.token)
    assert cancelled.status_code == 204, cancelled.text
    assert step(api_client, second, "confirmed", world.farmer.token, world.buyer2.token).status_code == 204


def test_two_orders_accepted_at_once_cannot_both_reserve_the_same_stock(world, api_client):
    listing_id = _listing(api_client, world, 5)
    orders = [_buy(api_client, world.buyer, listing_id, 4), _buy(api_client, world.buyer2, listing_id, 4)]

    with ThreadPoolExecutor(2) as pool:
        results = list(
            pool.map(lambda o: step(api_client, o, "confirmed", world.farmer.token, world.buyer.token), orders)
        )

    assert sorted(r.status_code for r in results) == [204, 422], [r.text for r in results]
    statuses = sorted(_order(api_client, world.farmer.token, o)["status"] for o in orders)
    assert statuses == ["confirmed", "pending"]


def test_the_job_completes_a_paid_delivery_and_leaves_an_unpaid_one(world, api_client):
    listing_id = _listing(api_client, world, 10)
    paid, unpaid = (_buy(api_client, world.buyer, listing_id) for _ in range(2))
    for order_id, cash in ((paid, True), (unpaid, False)):
        walk(api_client, order_id, world.farmer.token, world.buyer.token, to="dispatched")
        assert _patch(api_client, world.farmer.token, order_id, to="delivered", cash_collected=cash).status_code == 204

    _sql(
        "update public.orders set delivered_at = now() - interval '4 days' "
        f"where id in ('{paid}', '{unpaid}'); select public.run_order_deadlines()"
    )

    assert _order(api_client, world.buyer.token, paid)["status"] == "completed"
    assert _order(api_client, world.buyer.token, unpaid)["status"] == "delivered"
    # no client may run the job
    for token in (world.buyer.token, world.farmer.token, world.admin.token):
        rpc = httpx.post(
            f"{LOCAL_URL}/rest/v1/rpc/run_order_deadlines",
            headers={"apikey": ANON_KEY, "Authorization": f"Bearer {token}"},
            json={},
            timeout=30,
        )
        assert rpc.status_code in (401, 403, 404), rpc.text
