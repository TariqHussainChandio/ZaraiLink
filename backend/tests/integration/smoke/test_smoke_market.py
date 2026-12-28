"""Plan U2 on the real stack: specifications, sorting, related listings, the seller's facts and the account wishlist."""

from __future__ import annotations

import pytest
from conftest import make_user


@pytest.fixture(scope="module")
def market(api_client):
    """Its own seller and two buyers, none needing an admin, so these run against any local database."""
    farmer_id, _, farmer = make_user("farmer")
    buyer = make_user("buyer")[2]
    other_buyer = make_user("buyer")[2]
    category = api_client("GET", "/api/v1/marketplace/categories", buyer).json()[0]["id"]
    ids = []
    for price in (300.0, 100.0):
        created = api_client(
            "POST",
            "/api/v1/marketplace/listings",
            farmer,
            json={
                "title": f"U2 smoke {price:.0f} {farmer_id[:8]}",
                "price": price,
                "unit": "kg",
                "quantity": 10,
                "category_id": category,
                "specifications": [{"label": "Weight", "value": "40 kg"}],
                "delivery_days": 3,
            },
        )
        assert created.status_code == 200, created.text
        ids.append(created.json()["id"])
    yield {"farmer": farmer, "farmer_id": farmer_id, "buyer": buyer, "other": other_buyer, "ids": ids}
    for listing_id in ids:
        api_client("DELETE", f"/api/v1/marketplace/listings/{listing_id}", farmer)


def _titles(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [row["id"] for row in response.json()]


def test_sorting_counting_and_the_listing_facts(market, api_client):
    mine = {"owner_id": market["farmer_id"]}
    dear, cheap = market["ids"]
    assert _titles(api_client("GET", "/api/v1/marketplace/listings", params={**mine, "sort": "price_asc"})) == [
        cheap,
        dear,
    ]
    assert _titles(api_client("GET", "/api/v1/marketplace/listings", params={**mine, "sort": "price_desc"})) == [
        dear,
        cheap,
    ]
    assert _titles(api_client("GET", "/api/v1/marketplace/listings", params={**mine, "sort": "rating"})) == [
        cheap,
        dear,
    ]
    count = api_client("GET", "/api/v1/marketplace/listings/count", params={**mine, "max_price": 150})
    assert count.json() == {"count": 1}
    listing = api_client("GET", f"/api/v1/marketplace/listings/{dear}").json()
    assert listing["specifications"] == [{"label": "Weight", "value": "40 kg"}]
    assert (listing["delivery_days"], listing["rating_avg"], listing["rating_count"]) == (3, None, 0)


def test_related_listings_and_seller_facts(market, api_client):
    first, second = market["ids"]
    related = api_client("GET", f"/api/v1/marketplace/listings/{first}/related").json()
    assert [row["id"] for row in related["same_seller"]] == [second]
    assert all(row["owner_id"] != market["farmer_id"] for row in related["similar"])
    seller = api_client("GET", f"/api/v1/marketplace/sellers/{market['farmer_id']}").json()
    assert (seller["active_listings"], seller["rating_count"], seller["rating_avg"]) == (2, 0, None)


def test_a_wishlist_is_the_buyers_alone(market, api_client):
    first, second = market["ids"]
    path = f"/api/v1/marketplace/wishlist/{first}"
    for _ in range(2):  # saving twice is one row
        assert api_client("PUT", path, market["buyer"]).status_code == 204
    assert _titles(api_client("GET", "/api/v1/marketplace/wishlist", market["buyer"])) == [first]
    assert _titles(api_client("GET", "/api/v1/marketplace/wishlist", market["other"])) == []
    assert api_client("DELETE", path, market["other"]).status_code == 204
    assert len(_titles(api_client("GET", "/api/v1/marketplace/wishlist", market["buyer"]))) == 1
    assert api_client("PUT", path, market["farmer"]).status_code == 403
    assert api_client("GET", "/api/v1/marketplace/wishlist").status_code == 401
    merged = api_client(
        "POST",
        "/api/v1/marketplace/wishlist/merge",
        market["buyer"],
        json={"listing_ids": [second, "00000000-0000-0000-0000-000000000000"]},
    )
    assert merged.status_code == 204, merged.text
    assert len(_titles(api_client("GET", "/api/v1/marketplace/wishlist", market["buyer"]))) == 2
    assert api_client("DELETE", path, market["buyer"]).status_code == 204
    assert _titles(api_client("GET", "/api/v1/marketplace/wishlist", market["buyer"])) == [second]


def test_saved_addresses_belong_to_their_owner_only(market, api_client):
    home = {"label": "Home", "address": "Street 1", "city": "Multan", "phone": "03001234567", "is_default": True}
    created = api_client("POST", "/api/v1/profile/addresses", market["buyer"], json=home)
    assert created.status_code == 200, created.text
    path = f"/api/v1/profile/addresses/{created.json()['id']}"
    changed = api_client("PUT", path, market["buyer"], json={**home, "label": "Farm"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["label"] == "Farm"
    mine = api_client("GET", "/api/v1/profile/addresses", market["buyer"]).json()
    assert [row["label"] for row in mine] == ["Farm"]
    assert api_client("GET", "/api/v1/profile/addresses", market["other"]).json() == []
    assert api_client("PUT", path, market["other"], json=home).status_code == 404
    assert api_client("DELETE", path, market["buyer"]).status_code == 204
