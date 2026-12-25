from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser, get_current_user, get_current_user_any_status
from app.dealer import service
from app.main import app

client = TestClient(app)

DEALER = AuthenticatedUser(id="dealer-1", email="d@x.com", role="dealer", access_token="tok")
FARMER = AuthenticatedUser(id="farmer-1", email="f@x.com", role="farmer", access_token="tok2")

ITEM = {"id": "inv-1", "dealer_id": DEALER.id, "stock_quantity": 10}


# Since B3 the legacy adjust is served by the IMS (inventory/service.legacy_adjust_stock): one movement through the
# atomic record_movement function at the default location. The Supabase calls are the faked edge here; the same path
# runs against the real database in test_smoke_inventory_api.py.
INV_REPO = "app.inventory.repository"
SHOP = {"id": "shop", "is_default": True, "is_active": True}


def _product(quantity: float) -> dict:
    return {
        "id": "inv-1",
        "dealer_id": DEALER.id,
        "sku": "S",
        "name": "Urea",
        "unit": "bag",
        "cost_price": None,
        "selling_price": None,
        "reorder_threshold": 0,
        "is_active": True,
        "created_at": "2026-10-11T08:00:00+00:00",
        "updated_at": "2026-10-11T08:00:00+00:00",
        "stock": [{"location_id": "shop", "quantity": quantity}],
        "listings": [],
    }


@pytest.mark.asyncio
async def test_adjust_stock_delegates_to_the_atomic_rpc():
    # The read-check-write happens inside `public.record_movement` (row-locked, validated against a real database by
    # pgTAP and the smoke tests); this checks the service passes one movement through with the right arguments.
    with (
        patch(f"{INV_REPO}.fetch_product", side_effect=[_product(10), _product(15)]),
        patch(f"{INV_REPO}.fetch_default_location", return_value=SHOP),
        patch(f"{INV_REPO}.record_movement", return_value="m1") as mock_rpc,
        patch(f"{INV_REPO}.fetch_row", return_value={"id": "m1"}),
    ):
        result = await service.adjust_stock_as_user(DEALER, "inv-1", "addition", 5, None)

    mock_rpc.assert_called_once_with(DEALER.access_token, "inv-1", "shop", "in", "RESTOCK", 5.0, None)
    assert result["stock_quantity"] == 15


@pytest.mark.asyncio
async def test_adjust_stock_rejects_going_negative():
    # `public.record_movement` raises SQLSTATE P0001 when the change would take stock below zero; the service must
    # translate that into a 422, not an unhandled 500.
    negative_stock_error = APIError({"message": "Only 10 in stock at this location", "code": "P0001"})
    with (
        patch(f"{INV_REPO}.fetch_product", return_value=_product(10)),
        patch(f"{INV_REPO}.fetch_default_location", return_value=SHOP),
        patch(f"{INV_REPO}.record_movement", side_effect=negative_stock_error),
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.adjust_stock_as_user(DEALER, "inv-1", "sale", 999, None)
    assert exc_info.value.status_code == 422
    assert exc_info.value.detail == "Only 10 in stock at this location"


@pytest.mark.asyncio
async def test_adjust_stock_rejects_missing_inventory_item():
    # A product that does not exist, or is not the caller's (row-level security hides it), is a 404, and nothing is
    # recorded.
    with (
        patch(f"{INV_REPO}.fetch_product", return_value=None),
        patch(f"{INV_REPO}.record_movement") as mock_rpc,
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.adjust_stock_as_user(DEALER, "missing", "sale", 1, None)
    assert exc_info.value.status_code == 404
    mock_rpc.assert_not_called()


def test_list_inventory_rejects_non_dealer_role():
    app.dependency_overrides[get_current_user] = lambda: FARMER
    try:
        response = client.get("/api/v1/dealer/inventory")
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 403


def test_list_inventory_allows_dealer_role():
    app.dependency_overrides[get_current_user] = lambda: DEALER
    try:
        with patch("app.dealer.router.service.fetch_inventory", return_value=[]):
            response = client.get("/api/v1/dealer/inventory")
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 200


def test_inventory_listings_route_matched_before_generic_id_route():
    app.dependency_overrides[get_current_user] = lambda: DEALER
    try:
        with patch("app.dealer.router.service.fetch_dealer_listings", return_value=[]) as mock_fetch:
            response = client.get("/api/v1/dealer/inventory/listings")
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 200
    mock_fetch.assert_called_once()


# --- required-document labels follow the request language (D21, Plan C C2) ------------------------------------------
#
# Only the Supabase client is faked (the outer edge); the dealer router, the dealer service, the shared
# application_documents helper and `get_language` all run for real. The same embed runs against the database in
# test_smoke_profile.py.

URDU_CNIC = "شناختی کارڈ کی نقل"


def _document(document_id: str, label: str, label_ur: str | None) -> dict:
    return {
        "id": document_id,
        "required_document_id": f"req-{document_id}",
        "file_name": f"{document_id}.pdf",
        "mime_type": "application/pdf",
        "size_bytes": 1024,
        "created_at": "2026-11-28T00:00:00+00:00",
        "required_document": {"id": f"req-{document_id}", "code": document_id, "label": label, "label_ur": label_ur},
    }


def _documents() -> list[dict]:
    # The second has no Urdu label yet: an Urdu request falls back to its English label, never an empty one.
    return [_document("cnic", "CNIC copy", URDU_CNIC), _document("ntn", "NTN certificate", None)]


def _supabase_returning(rows: list[dict]) -> MagicMock:
    query = MagicMock()
    for method in ("select", "eq", "order", "limit", "insert"):
        getattr(query, method).return_value = query
    query.execute = AsyncMock(return_value=SimpleNamespace(data=rows))
    supabase = MagicMock()
    supabase.table.return_value = query
    return supabase


LANGUAGE_CASES = [
    ({"Accept-Language": "ur"}, [URDU_CNIC, "NTN certificate"]),
    ({"Accept-Language": "ur-PK, en;q=0.5"}, [URDU_CNIC, "NTN certificate"]),
    ({"Accept-Language": "en"}, ["CNIC copy", "NTN certificate"]),
    ({}, ["CNIC copy", "NTN certificate"]),
]
LANGUAGE_IDS = ["urdu", "urdu-region", "english", "no-header"]


@pytest.mark.parametrize(("headers", "labels"), LANGUAGE_CASES, ids=LANGUAGE_IDS)
def test_my_documents_are_labelled_in_the_request_language(headers, labels):
    supabase = _supabase_returning(_documents())
    app.dependency_overrides[get_current_user_any_status] = lambda: DEALER
    try:
        with patch("app.common.application_documents.get_user_scoped_client", AsyncMock(return_value=supabase)):
            response = client.get("/api/v1/dealer/application/documents", headers=headers)
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    assert response.status_code == 200, response.text
    refs = [d["required_document"] for d in response.json()]
    assert [r["label"] for r in refs] == labels
    # The shape is unchanged: the Urdu text replaces the English in `label`, and no `label_ur` leaks out.
    assert all(set(r) == {"id", "code", "label"} for r in refs)
    supabase.table.assert_called_with("dealer_documents")


@pytest.mark.parametrize(
    ("headers", "label"),
    [({"Accept-Language": "ur"}, URDU_CNIC), ({"Accept-Language": "en"}, "CNIC copy"), ({}, "CNIC copy")],
    ids=["urdu", "english", "no-header"],
)
def test_a_registered_document_is_labelled_in_the_request_language(headers, label):
    supabase = _supabase_returning([_documents()[0]])
    app.dependency_overrides[get_current_user_any_status] = lambda: DEALER
    try:
        with patch("app.common.application_documents.get_user_scoped_client", AsyncMock(return_value=supabase)):
            response = client.post(
                "/api/v1/dealer/application/documents",
                json={"storage_path": f"{DEALER.id}/cnic.pdf", "file_name": "cnic.pdf", "required_document_id": None},
                headers=headers,
            )
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    assert response.status_code == 201, response.text
    ref = response.json()["required_document"]
    assert ref == {"id": "req-cnic", "code": "cnic", "label": label}


def test_an_urdu_document_label_with_no_urdu_text_falls_back_to_english():
    rows = [_document("cnic", "CNIC copy", "   ")]
    supabase = _supabase_returning(rows)
    app.dependency_overrides[get_current_user_any_status] = lambda: DEALER
    try:
        with patch("app.common.application_documents.get_user_scoped_client", AsyncMock(return_value=supabase)):
            response = client.get("/api/v1/dealer/application/documents", headers={"Accept-Language": "ur"})
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    assert response.json()[0]["required_document"]["label"] == "CNIC copy"


def _application() -> dict:
    return {
        "id": DEALER.id,
        "full_name": "Dealer One",
        "phone": None,
        "account_status": "pending",
        "account_status_reason": None,
        "application_submitted_at": "2026-11-28T00:00:00+00:00",
        "created_at": "2026-11-28T00:00:00+00:00",
        "dealer_profile": None,
        "dealer_documents": _documents(),
    }


def test_the_admin_read_embeds_the_urdu_label_column():
    from app.dealer.repository import APPLICATION_FOR_ADMIN_SELECT

    assert "required_document:required_documents(id,code,label,label_ur)" in APPLICATION_FOR_ADMIN_SELECT


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("language", "labels"),
    [("ur", [URDU_CNIC, "NTN certificate"]), ("en", ["CNIC copy", "NTN certificate"])],
    ids=["urdu", "english"],
)
async def test_the_admin_dealer_reads_label_documents_in_the_request_language(language, labels):
    # The admin module reaches dealer applications only through these service functions; they localize the embedded
    # documents and keep the DealerApplicationForAdmin shape.
    from app.dealer.schemas import DealerApplicationForAdmin

    with (
        patch("app.dealer.service.repo.fetch_application_for_admin", AsyncMock(return_value=_application())),
        patch("app.dealer.service.repo.fetch_applications_for_admin", AsyncMock(return_value=[_application()])),
    ):
        one = await service.fetch_application_for_admin(DEALER, DEALER.id, language)
        many = await service.fetch_applications_for_admin(DEALER, "pending", language)
    for application in (one, many[0]):
        refs = [d["required_document"] for d in application["dealer_documents"]]
        assert [r["label"] for r in refs] == labels
        assert all(set(r) == {"id", "code", "label"} for r in refs)
        DealerApplicationForAdmin.model_validate(application)


@pytest.mark.asyncio
async def test_the_admin_dealer_read_defaults_to_english():
    with patch("app.dealer.service.repo.fetch_application_for_admin", AsyncMock(return_value=_application())):
        application = await service.fetch_application_for_admin(DEALER, DEALER.id)
    assert application["dealer_documents"][0]["required_document"]["label"] == "CNIC copy"
