"""Plan O4 on the real stack: failed delivery, returns and refunds, each with the allowed path and the refused one."""

from __future__ import annotations

from checkout_bodies import COLLECT
from order_moves import walk

REASON = {"reason": "Half of it was damp"}


def _order(api_client, world, to: str) -> str:
    checkout = api_client(
        "POST",
        "/api/v1/orders/checkout",
        world.buyer.token,
        json={**COLLECT, "cart_items": [{"listing_id": world.farmer_listing_id, "quantity": 1}]},
    )
    assert checkout.status_code == 200, checkout.text
    order_id = checkout.json()[0]["id"]
    walk(api_client, order_id, world.farmer.token, world.buyer.token, to=to)
    return order_id


def _read(api_client, token: str, order_id: str) -> dict:
    response = api_client("GET", f"/api/v1/orders/{order_id}", token)
    assert response.status_code == 200, response.text
    return response.json()


def _quantity(api_client, world) -> float:
    response = api_client("GET", f"/api/v1/marketplace/listings/{world.farmer_listing_id}", world.farmer.token)
    assert response.status_code == 200, response.text
    return response.json()["quantity"]


def _send(api_client, method: str, order_id: str, path: str, token: str, body: dict | None = None) -> int:
    return api_client(method, f"/api/v1/orders/{order_id}/{path}", token, json=body).status_code


def test_a_return_and_its_cash_refund_each_step_by_its_own_side(world, api_client):
    order_id = _order(api_client, world, "delivered")
    buyer, seller = world.buyer.token, world.farmer.token
    shelf = _quantity(api_client, world)

    assert _send(api_client, "POST", order_id, "return", seller, REASON) == 403
    assert _send(api_client, "POST", order_id, "return", buyer, REASON) == 204
    assert _send(api_client, "PATCH", order_id, "return", buyer, {"approve": True}) == 403
    assert _send(api_client, "PATCH", order_id, "return", seller, {"approve": True}) == 204
    assert _send(api_client, "POST", order_id, "goods-received", buyer, {"resellable": True}) == 403
    assert _send(api_client, "POST", order_id, "goods-received", seller, {"resellable": True}) == 204
    assert _send(api_client, "POST", order_id, "goods-received", seller, {"resellable": True}) == 422
    assert _quantity(api_client, world) == shelf + 1

    order = _read(api_client, buyer, order_id)
    assert (order["status"], order["order_return"]["status"], order["refund"]) == ("returned", "received", None)

    refund = {"amount": order["total"], "method": "cash"}
    assert _send(api_client, "POST", order_id, "refund", buyer, refund) == 403
    assert _send(api_client, "POST", order_id, "refund", seller, {**refund, "amount": order["total"] + 1}) == 422
    assert _send(api_client, "POST", order_id, "refund", seller, refund) == 204
    assert _send(api_client, "PATCH", order_id, "refund", seller) == 403
    assert _send(api_client, "PATCH", order_id, "refund", buyer) == 204
    order = _read(api_client, seller, order_id)
    assert order["refund"]["confirmed_at"]
    assert [p["status"] for p in order["payments"]] == ["refunded"]


def test_a_failed_delivery_returns_the_goods_to_the_listing_once(world, api_client):
    order_id = _order(api_client, world, "dispatched")
    shelf = _quantity(api_client, world)
    failed = {"to": "delivery_failed", "reason": "Nobody at the address"}
    path = f"/api/v1/orders/{order_id}/status"

    assert api_client("PATCH", path, world.buyer.token, json=failed).status_code == 403
    assert api_client("PATCH", path, world.farmer.token, json=failed).status_code == 204
    assert _read(api_client, world.buyer.token, order_id)["status"] == "delivery_failed"
    assert _send(api_client, "POST", order_id, "goods-received", world.farmer.token, {"resellable": True}) == 204
    assert _quantity(api_client, world) == shelf + 1
    assert _read(api_client, world.buyer.token, order_id)["status"] == "returned"


def test_a_refused_return_brings_nothing_back(world, api_client):
    order_id = _order(api_client, world, "completed")
    assert _send(api_client, "POST", order_id, "return", world.buyer.token, REASON) == 204
    assert _send(api_client, "PATCH", order_id, "return", world.farmer.token, {"approve": False}) == 422
    refusal = {"approve": False, "reason": "It left dry"}
    assert _send(api_client, "PATCH", order_id, "return", world.farmer.token, refusal) == 204
    assert _send(api_client, "POST", order_id, "goods-received", world.farmer.token, {"resellable": True}) == 422
    order = _read(api_client, world.buyer.token, order_id)
    assert (order["status"], order["order_return"]["decision_reason"]) == ("completed", "It left dry")
    assert order["dispute_until"]
