"""P5a smoke matrix — reference-data domain (currencies, units; admin-only writes on the
generic {table}/rows endpoints)."""

from __future__ import annotations


def test_public_reads_need_no_auth(world, api_client):
    currencies = api_client("GET", "/api/v1/reference-data/currencies")
    assert currencies.status_code == 200, currencies.text

    units = api_client("GET", "/api/v1/reference-data/units")
    assert units.status_code == 200, units.text


def test_generic_rows_read(world, api_client):
    response = api_client("GET", "/api/v1/reference-data/units/rows", world.buyer.token)
    assert response.status_code == 200, response.text


def test_admin_can_create_update_delete_a_unit_row(world, api_client):
    created = api_client(
        "POST",
        "/api/v1/reference-data/units/rows",
        world.admin.token,
        json={"code": "smoke-unit", "label": "Smoke Unit"},
    )
    assert created.status_code == 201, created.text
    row_id = created.json()["id"]

    updated = api_client(
        "PATCH", f"/api/v1/reference-data/units/rows/{row_id}", world.admin.token, json={"label": "Smoke Unit Renamed"}
    )
    assert updated.status_code == 204, updated.text

    deleted = api_client("DELETE", f"/api/v1/reference-data/units/rows/{row_id}", world.admin.token)
    assert deleted.status_code == 204, deleted.text


def test_non_admin_cannot_write_reference_data(world, api_client):
    response = api_client(
        "POST", "/api/v1/reference-data/units/rows", world.buyer.token, json={"code": "nope", "label": "Nope"}
    )
    assert response.status_code == 403


def test_unit_labels_follow_the_request_language(world, api_client):
    english = {u["code"]: u["label"] for u in api_client("GET", "/api/v1/reference-data/units?limit=100").json()}
    urdu = {
        u["code"]: u["label"]
        for u in api_client("GET", "/api/v1/reference-data/units?limit=100", headers={"Accept-Language": "ur"}).json()
    }
    assert urdu.keys() == english.keys()
    # `kg` is seeded with an Urdu label (20261126080000_urdu_localization.sql).
    assert urdu["kg"] == "کلو گرام"
    assert english["kg"] != urdu["kg"]


# --- D21 follow-up (2026-11-29): a currency's name in both languages ------------------------------------------------


def test_currency_names_follow_the_request_language(world, api_client):
    english = {c["code"]: c for c in api_client("GET", "/api/v1/reference-data/currencies").json()}
    urdu = {
        c["code"]: c
        for c in api_client("GET", "/api/v1/reference-data/currencies", headers={"Accept-Language": "ur"}).json()
    }
    # PKR is seeded with its Urdu name (20261129100000_currency_name_ur.sql); the symbol is the same in both.
    assert english["PKR"]["name"] == "Pakistani Rupee"
    assert urdu["PKR"]["name"] == "پاکستانی روپیہ"
    assert urdu["PKR"]["symbol"] == english["PKR"]["symbol"]
    assert "name_ur" not in urdu["PKR"]


def test_admin_writes_a_currency_urdu_name_and_a_farmer_cannot(world, api_client):
    created = api_client(
        "POST",
        "/api/v1/reference-data/currencies/rows",
        world.admin.token,
        json={"code": "SMK", "symbol": "S", "name": "Smoke Coin", "name_ur": " دھواں سکہ "},
    )
    assert created.status_code == 201, created.text
    row_id = created.json()["id"]
    try:
        # The admin's row read is raw: English and Urdu side by side, the Urdu trimmed, in any request language.
        rows = api_client("GET", "/api/v1/reference-data/currencies/rows?limit=100", headers={"Accept-Language": "ur"})
        row = next(r for r in rows.json() if r["id"] == row_id)
        assert (row["name"], row["name_ur"]) == ("Smoke Coin", "دھواں سکہ")

        # Refused path: a farmer may not change it, and nothing changes.
        refused = api_client(
            "PATCH", f"/api/v1/reference-data/currencies/rows/{row_id}", world.farmer.token, json={"name_ur": "نہیں"}
        )
        assert refused.status_code == 403, refused.text

        # Allowed path: the admin clears it with a blank value, so the currency falls back to its English name.
        cleared = api_client(
            "PATCH", f"/api/v1/reference-data/currencies/rows/{row_id}", world.admin.token, json={"name_ur": "  "}
        )
        assert cleared.status_code == 204, cleared.text
        rows = api_client("GET", "/api/v1/reference-data/currencies/rows?limit=100")
        assert next(r for r in rows.json() if r["id"] == row_id)["name_ur"] is None
        urdu = api_client("GET", "/api/v1/reference-data/currencies", headers={"Accept-Language": "ur"}).json()
        assert next(c for c in urdu if c["id"] == row_id)["name"] == "Smoke Coin"
    finally:
        api_client("DELETE", f"/api/v1/reference-data/currencies/rows/{row_id}", world.admin.token)
