"""
Reference Data — the Phase 3 vertical-slice domain (now just currencies/units; country/
province/city/phone_codes were dropped in Phase 0.5b for free-text fields). Two layers:
1. Service-level: create/update/delete_row call the repository AND log_admin_action with the
   right arguments (repo + audit log mocked).
2. Router-level (through the real FastAPI app): public GET routes work with NO Authorization
   header (proving the "public read, no auth dependency" decision is actually wired, not just
   documented), and admin-write routes reject an unauthenticated caller.
"""

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthenticatedUser
from app.common.reference_data import service
from app.main import app

client = TestClient(app)

ADMIN = AuthenticatedUser(id="admin-1", email="a@x.com", role="admin", access_token="admin-token")


# --- service layer -----------------------------------------------------------------------


@pytest.mark.asyncio
async def test_create_row_writes_the_row_and_leaves_the_audit_to_the_database():
    with (
        patch(
            "app.common.reference_data.service.repo.create_row", return_value={"id": "row-1", "code": "PKR"}
        ) as mock_create,
        patch("app.common.reference_data.service.log_admin_action", new=AsyncMock(), create=True) as mock_log,
    ):
        result = await service.create_row(
            ADMIN, "currencies", {"code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee"}
        )

    mock_create.assert_called_once_with(
        ADMIN.access_token, "currencies", {"code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee"}
    )
    # The database writes the audit row in the same transaction (20261023080000); the service writes none of its own.
    mock_log.assert_not_awaited()
    assert result == {"id": "row-1", "code": "PKR"}


@pytest.mark.asyncio
async def test_delete_row_leaves_the_audit_to_the_database():
    with (
        patch("app.common.reference_data.service.repo.delete_row") as mock_delete,
        patch("app.common.reference_data.service.log_admin_action", new=AsyncMock(), create=True) as mock_log,
    ):
        await service.delete_row(ADMIN, "units", "unit-1")

    mock_delete.assert_called_once_with(ADMIN.access_token, "units", "unit-1")
    # The database writes the audit row in the same transaction (20261023080000); the service writes none of its own.
    mock_log.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_row_writes_the_patch_and_leaves_the_audit_to_the_database():
    with (
        patch("app.common.reference_data.service.repo.update_row") as mock_update,
        patch("app.common.reference_data.service.log_admin_action", new=AsyncMock(), create=True) as mock_log,
    ):
        await service.update_row(ADMIN, "units", "unit-1", {"label": "Kilogram"})

    mock_update.assert_called_once_with(ADMIN.access_token, "units", "unit-1", {"label": "Kilogram"})
    # The database writes the audit row in the same transaction (20261023080000); the service writes none of its own.
    mock_log.assert_not_awaited()


# --- router layer (real app, real dependency-injection chain) ----------------------------


def test_list_currencies_requires_no_authorization_header():
    with patch(
        "app.common.reference_data.router.service.fetch_currencies",
        return_value=[{"id": "1", "code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee"}],
    ):
        response = client.get("/api/v1/reference-data/currencies")
    assert response.status_code == 200
    assert response.json() == [{"id": "1", "code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee"}]


def test_create_row_without_authorization_header_is_rejected():
    response = client.post("/api/v1/reference-data/currencies/rows", json={"code": "X"})
    assert response.status_code != 200
    assert response.status_code != 201


def test_generic_rows_read_is_public_too():
    with patch(
        "app.common.reference_data.router.service.fetch_rows",
        return_value=[{"id": "1", "code": "kg", "label": "Kilogram", "applies_to": None}],
    ):
        response = client.get("/api/v1/reference-data/units/rows")
    assert response.status_code == 200


# --- D21: unit labels in the request's language ----------------------------------------------------------------------

_UNIT_ROWS = [
    {"id": "1", "code": "kg", "label": "Kilogram", "label_ur": "کلو گرام", "applies_to": None},
    # No Urdu label yet: the English is shown rather than an empty one.
    {"id": "2", "code": "dozen", "label": "Dozen", "label_ur": None, "applies_to": None},
]


def _get_units(headers: dict[str, str]) -> list[dict]:
    with patch("app.common.reference_data.service.repo.fetch_units", return_value=_UNIT_ROWS):
        response = client.get("/api/v1/reference-data/units", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_units_in_urdu_for_an_urdu_request_with_english_where_urdu_is_missing():
    units = _get_units({"Accept-Language": "ur"})
    assert [u["label"] for u in units] == ["کلو گرام", "Dozen"]


@pytest.mark.parametrize("headers", [{"Accept-Language": "en"}, {}])
def test_units_in_english_for_an_english_or_unmarked_request(headers):
    units = _get_units(headers)
    assert [u["label"] for u in units] == ["Kilogram", "Dozen"]


def test_units_keep_their_response_shape():
    units = _get_units({"Accept-Language": "ur"})
    assert set(units[0]) == {"id", "code", "label", "applies_to"}


# --- D21 amendment: the admin editor reads and writes `label_ur` raw --------------------------------------------------

_UNITS = "app.common.reference_data"


@pytest.fixture
def as_admin():
    from app.auth.dependencies import get_current_user

    app.dependency_overrides[get_current_user] = lambda: ADMIN
    yield
    app.dependency_overrides.pop(get_current_user, None)


@pytest.mark.parametrize("headers", [{"Accept-Language": "ur"}, {"Accept-Language": "en"}, {}])
def test_the_admin_rows_read_has_label_ur_beside_label_in_any_language(headers):
    with patch(f"{_UNITS}.service.repo.fetch_rows", return_value=_UNIT_ROWS):
        response = client.get("/api/v1/reference-data/units/rows", headers=headers)
    assert response.status_code == 200, response.text
    # Raw, never translated: the edit form fills English and Urdu from their own columns.
    assert [(u["label"], u["label_ur"]) for u in response.json()] == [("Kilogram", "کلو گرام"), ("Dozen", None)]


@pytest.mark.parametrize("headers", [{"Accept-Language": "ur"}, {}])
def test_the_currency_rows_read_has_name_ur_beside_name_in_any_language(headers):
    row = {"id": "1", "code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee", "name_ur": "پاکستانی روپیہ"}
    with patch(f"{_UNITS}.service.repo.fetch_rows", return_value=[row]):
        response = client.get("/api/v1/reference-data/currencies/rows", headers=headers)
    assert response.json() == [row]


def test_an_admin_creates_a_unit_with_an_urdu_label_and_gets_it_back(as_admin):
    created = {"id": "u-1", "code": "maund", "label": "Maund", "label_ur": "من", "applies_to": "weight"}
    with patch(f"{_UNITS}.service.repo.create_row", return_value=created) as mock_create:
        response = client.post(
            "/api/v1/reference-data/units/rows",
            json={"code": "maund", "label": "Maund", "label_ur": "  من  ", "applies_to": "weight"},
        )
    assert response.status_code == 201, response.text
    assert response.json() == created
    # Trimmed before it reaches the database.
    mock_create.assert_called_once_with(
        ADMIN.access_token, "units", {"code": "maund", "label": "Maund", "label_ur": "من", "applies_to": "weight"}
    )


def test_an_admin_updates_the_urdu_label_only(as_admin):
    with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
        response = client.patch("/api/v1/reference-data/units/rows/u-1", json={"label_ur": "کلو"})
    assert response.status_code == 204, response.text
    mock_update.assert_called_once_with(ADMIN.access_token, "units", "u-1", {"label_ur": "کلو"})


@pytest.mark.parametrize("blank", ["", "   ", None])
def test_a_blank_urdu_label_clears_it(as_admin, blank):
    # Blank means "no Urdu yet", so the unit falls back to its English label; the DB check refuses an empty string.
    with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
        response = client.patch("/api/v1/reference-data/units/rows/u-1", json={"label_ur": blank})
    assert response.status_code == 204, response.text
    mock_update.assert_called_once_with(ADMIN.access_token, "units", "u-1", {"label_ur": None})


@pytest.mark.parametrize("bad", ["م" * 121, 5, ["من"]])
@pytest.mark.parametrize("method", ["POST", "PATCH"])
def test_an_over_long_or_non_text_urdu_label_is_a_422_and_never_written(as_admin, bad, method):
    path = "/api/v1/reference-data/units/rows" + ("/u-1" if method == "PATCH" else "")
    with (
        patch(f"{_UNITS}.service.repo.create_row") as mock_create,
        patch(f"{_UNITS}.service.repo.update_row") as mock_update,
    ):
        response = client.request(method, path, json={"code": "x", "label": "X", "label_ur": bad})
    assert response.status_code == 422, response.text
    assert response.json()["errors"][0]["loc"] == ["body", "label_ur"]
    mock_create.assert_not_called()
    mock_update.assert_not_called()


def test_the_urdu_label_of_exactly_120_characters_is_accepted(as_admin):
    with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
        response = client.patch("/api/v1/reference-data/units/rows/u-1", json={"label_ur": "م" * 120})
    assert response.status_code == 204, response.text
    mock_update.assert_called_once()


@pytest.mark.parametrize("role", ["farmer", "buyer", "dealer", "expert"])
@pytest.mark.parametrize("method", ["POST", "PATCH"])
def test_a_non_admin_cannot_write_label_ur(role, method):
    from app.auth.dependencies import get_current_user

    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=f"{role}-1", email="u@x.com", role=role, access_token="user-token"
    )
    path = "/api/v1/reference-data/units/rows" + ("/u-1" if method == "PATCH" else "")
    try:
        with (
            patch(f"{_UNITS}.service.repo.create_row") as mock_create,
            patch(f"{_UNITS}.service.repo.update_row") as mock_update,
        ):
            response = client.request(method, path, json={"code": "x", "label": "X", "label_ur": "من"})
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 403, response.text
    mock_create.assert_not_called()
    mock_update.assert_not_called()


def test_the_public_units_read_still_carries_no_label_ur():
    # The public read keeps the C2 shape: `label` already in the request's language, no `label_ur`.
    for headers in ({"Accept-Language": "ur"}, {}):
        assert all("label_ur" not in unit for unit in _get_units(headers))


# --- D21 follow-up (2026-11-29): a currency's name in both languages ------------------------------------------------

_CURRENCY_ROWS = [
    {"id": "1", "code": "PKR", "symbol": "Rs.", "name": "Pakistani Rupee", "name_ur": "پاکستانی روپیہ"},
    # No Urdu name yet: the English is shown rather than an empty one.
    {"id": "2", "code": "USD", "symbol": "$", "name": "US Dollar", "name_ur": None},
]


def _get_currencies(headers: dict[str, str]) -> list[dict]:
    with patch("app.common.reference_data.service.repo.fetch_currencies", return_value=_CURRENCY_ROWS):
        response = client.get("/api/v1/reference-data/currencies", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_currencies_in_urdu_for_an_urdu_request_with_english_where_urdu_is_missing():
    assert [c["name"] for c in _get_currencies({"Accept-Language": "ur"})] == ["پاکستانی روپیہ", "US Dollar"]


@pytest.mark.parametrize("headers", [{"Accept-Language": "en"}, {}])
def test_currencies_in_english_for_an_english_or_unmarked_request(headers):
    currencies = _get_currencies(headers)
    assert [c["name"] for c in currencies] == ["Pakistani Rupee", "US Dollar"]
    # The public read keeps one shape: no `name_ur`, and the symbol is never translated.
    assert all(set(c) == {"id", "code", "symbol", "name"} for c in currencies)
    assert [c["symbol"] for c in currencies] == ["Rs.", "$"]


def test_an_admin_creates_a_currency_with_an_urdu_name_and_gets_it_back(as_admin):
    created = {"id": "c-1", "code": "USD", "symbol": "$", "name": "US Dollar", "name_ur": "امریکی ڈالر"}
    with patch(f"{_UNITS}.service.repo.create_row", return_value=created) as mock_create:
        response = client.post(
            "/api/v1/reference-data/currencies/rows",
            json={"code": "USD", "symbol": "$", "name": "US Dollar", "name_ur": " امریکی ڈالر "},
        )
    assert response.status_code == 201, response.text
    assert response.json() == created
    mock_create.assert_called_once_with(
        ADMIN.access_token,
        "currencies",
        {"code": "USD", "symbol": "$", "name": "US Dollar", "name_ur": "امریکی ڈالر"},
    )


@pytest.mark.parametrize("blank", ["", "   ", None])
def test_a_blank_currency_urdu_name_clears_it(as_admin, blank):
    with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
        response = client.patch("/api/v1/reference-data/currencies/rows/c-1", json={"name_ur": blank})
    assert response.status_code == 204, response.text
    mock_update.assert_called_once_with(ADMIN.access_token, "currencies", "c-1", {"name_ur": None})


@pytest.mark.parametrize("bad", ["ر" * 121, 5])
def test_an_over_long_or_non_text_currency_urdu_name_is_a_422_and_never_written(as_admin, bad):
    with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
        response = client.patch("/api/v1/reference-data/currencies/rows/c-1", json={"name_ur": bad})
    assert response.status_code == 422, response.text
    assert response.json()["errors"][0]["loc"] == ["body", "name_ur"]
    mock_update.assert_not_called()


@pytest.mark.parametrize("role", ["farmer", "buyer", "dealer", "expert"])
def test_a_non_admin_cannot_write_a_currency_urdu_name(role):
    from app.auth.dependencies import get_current_user

    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=f"{role}-1", email="u@x.com", role=role, access_token="user-token"
    )
    try:
        with patch(f"{_UNITS}.service.repo.update_row") as mock_update:
            response = client.patch("/api/v1/reference-data/currencies/rows/c-1", json={"name_ur": "روپیہ"})
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 403, response.text
    mock_update.assert_not_called()
