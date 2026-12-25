"""P5a smoke matrix — profile domain (the generic own-profile update endpoint, shared across all
roles)."""

from __future__ import annotations

import os

import httpx


def test_update_own_profile(world, api_client):
    response = api_client(
        "PATCH", "/api/v1/profile", world.buyer.token, json={"full_name": "Smoke Buyer Updated", "city": "Lahore"}
    )
    assert response.status_code == 204, response.text


def test_cannot_self_assign_role_via_profile_endpoint(world, api_client, find_profile):
    # ProfileUpdateRequest has no `role` field at all — an extra field in the JSON body is
    # silently ignored by pydantic rather than erroring, so the real proof is that the role
    # genuinely never changes, not just that the call itself returns 204.
    response = api_client(
        "PATCH", "/api/v1/profile", world.buyer.token, json={"full_name": "Still Buyer", "role": "admin"}
    )
    assert response.status_code == 204, response.text

    buyer_row = find_profile(world.buyer.id)
    assert buyer_row is not None
    assert buyer_row["role"] == "buyer"


def _own_language(token: str) -> str:
    """The caller's own `profiles.preferred_language`, read the way the app reads its profile (PostgREST, own row)."""
    anon_key = os.environ["LOCAL_SUPABASE_ANON_KEY"]
    response = httpx.get(
        f"{os.environ['LOCAL_SUPABASE_URL']}/rest/v1/profiles",
        params={"select": "preferred_language"},
        headers={"apikey": anon_key, "Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200, response.text
    return response.json()[0]["preferred_language"]


def test_preferred_language_is_saved_and_read_back(world, api_client):
    # D21: the choice reaches the profile, which the emails follow; a second user's row is untouched.
    saved = api_client("PATCH", "/api/v1/profile", world.buyer.token, json={"preferred_language": "ur"})
    assert saved.status_code == 204, saved.text
    assert _own_language(world.buyer.token) == "ur"
    assert _own_language(world.farmer.token) == "en"

    refused = api_client("PATCH", "/api/v1/profile", world.buyer.token, json={"preferred_language": "fr"})
    assert refused.status_code == 422, refused.text
    assert _own_language(world.buyer.token) == "ur"

    back = api_client("PATCH", "/api/v1/profile", world.buyer.token, json={"preferred_language": "en"})
    assert back.status_code == 204, back.text
    assert _own_language(world.buyer.token) == "en"


def test_required_documents_follow_the_request_language(world, api_client):
    english = api_client("GET", "/api/v1/profile/application/required-documents", world.dealer.token)
    urdu = api_client(
        "GET", "/api/v1/profile/application/required-documents", world.dealer.token, headers={"Accept-Language": "ur"}
    )
    assert english.status_code == 200, english.text
    assert urdu.status_code == 200, urdu.text
    assert [d["id"] for d in english.json()] == [d["id"] for d in urdu.json()]
    # The seeded dealer documents carry Urdu labels (20261126080000_urdu_localization.sql).
    assert any(e["label"] != u["label"] for e, u in zip(english.json(), urdu.json(), strict=True))
