"""Plan O5 on the real stack: the cart is its owner's, follows the account, and each line is checked."""

from __future__ import annotations

import pytest
from checkout_bodies import COLLECT


@pytest.fixture(autouse=True)
def empty_cart(world, api_client):
    for line in _cart(api_client, world.buyer.token):
        api_client("DELETE", f"/api/v1/cart/{line['listing_id']}", world.buyer.token)


def _cart(api_client, token: str) -> list[dict]:
    response = api_client("GET", "/api/v1/cart", token)
    assert response.status_code == 200, response.text
    return response.json()


def _put(api_client, world, quantity: int, token: str | None = None, **extra):
    return api_client(
        "PUT",
        f"/api/v1/cart/{world.farmer_listing_id}",
        token or world.buyer.token,
        json={"quantity": quantity, **extra},
    )


def test_a_cart_is_read_by_its_owner_alone(world, api_client):
    assert _put(api_client, world, 2).status_code == 204
    (line,) = _cart(api_client, world.buyer.token)
    assert (line["listing_id"], line["quantity"], line["problem"]) == (world.farmer_listing_id, 2, None)
    assert _cart(api_client, world.dealer.token) == []
    assert api_client("DELETE", f"/api/v1/cart/{world.farmer_listing_id}", world.dealer.token).status_code == 204
    assert len(_cart(api_client, world.buyer.token)) == 1
    assert _put(api_client, world, 1, token=world.farmer.token).status_code == 422  # their own listing
    assert api_client("GET", "/api/v1/cart", world.expert.token).status_code == 403


def test_more_than_is_left_is_flagged_without_the_figure(world, api_client):
    assert _put(api_client, world, 100_000).status_code == 204
    (line,) = _cart(api_client, world.buyer.token)
    assert line["problem"] == "not_enough"
    assert not {"available", "stock"} & set(line)


def test_a_guests_lines_merge_once_and_checkout_empties_them(world, api_client):
    guest = {"items": [{"listing_id": world.farmer_listing_id, "quantity": 2}]}
    for _ in range(2):
        merged = api_client("POST", "/api/v1/cart/merge", world.buyer.token, json=guest)
        assert merged.status_code == 200, merged.text
        assert [line["quantity"] for line in merged.json()] == [2]
    ordered = api_client(
        "POST",
        "/api/v1/orders/checkout",
        world.buyer.token,
        json={**COLLECT, "cart_items": [{"listing_id": world.farmer_listing_id, "quantity": 2}]},
    )
    assert ordered.status_code == 200, ordered.text
    assert _cart(api_client, world.buyer.token) == []
