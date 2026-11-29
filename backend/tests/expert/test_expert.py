from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthenticatedUser, get_current_user, get_current_user_any_status
from app.common import application_documents
from app.common.errors import AppHTTPException
from app.expert import service
from app.main import app

client = TestClient(app)


@pytest.mark.asyncio
async def test_a_document_outside_the_applicants_own_folder_is_refused_before_any_write():
    # The database refuses it too (fill_application_document); the API says so first, with a clear message.
    with pytest.raises(AppHTTPException) as caught:
        await application_documents.register(
            "tok", application_documents.EXPERT, "expert-1", "expert-2/degree.pdf", "degree.pdf", None
        )
    assert caught.value.status_code == 422


def test_sorted_verifications_puts_newest_first():
    expert = {
        "expert_verifications": [
            {"created_at": "2026-01-01T00:00:00Z"},
            {"created_at": "2026-03-01T00:00:00Z"},
            {"created_at": "2026-02-01T00:00:00Z"},
        ]
    }
    sorted_expert = service._sorted_verifications(expert)
    dates = [v["created_at"] for v in sorted_expert["expert_verifications"]]
    assert dates == ["2026-03-01T00:00:00Z", "2026-02-01T00:00:00Z", "2026-01-01T00:00:00Z"]


def test_document_url_route_requires_admin():
    response = client.get("/api/v1/expert/admin/expert-1/documents/doc-1/url")
    assert response.status_code == 401


def test_the_old_single_document_route_is_gone():
    # A3b: every document is opened by its own id; the route that guessed "the newest" is retired.
    response = client.get("/api/v1/expert/admin/expert-1/document-url")
    assert response.status_code in (401, 404)


def test_list_experts_route_is_public():
    with patch("app.expert.router.service.fetch_experts", return_value=[]):
        response = client.get("/api/v1/expert")
    assert response.status_code == 200


def test_admin_route_is_matched_before_generic_expert_id_route():
    # If route ordering were wrong, GET /api/v1/expert/admin would be interpreted as
    # GET /api/v1/expert/{expert_id} with expert_id="admin" (the public route) instead of the
    # admin-only list route — this would leak the wrong response shape/auth requirement.
    response = client.get("/api/v1/expert/admin")
    # Admin route requires auth -> 401, NOT the public single-expert 200/404 path.
    assert response.status_code == 401


# --- required-document labels follow the request language (D21)

ADMIN = AuthenticatedUser(id="admin-1", email="a@x.com", role="admin", access_token="tok-a")


def _expert_row() -> dict:
    return {
        "id": "expert-1",
        "verification_status": "pending",
        "created_at": "2026-10-01T00:00:00+00:00",
        "updated_at": "2026-10-01T00:00:00+00:00",
        "expert_verifications": [],
        "expert_documents": [
            {
                "id": "doc-1",
                "required_document_id": "rd-1",
                "file_name": "degree.pdf",
                "created_at": "2026-10-01T00:00:00+00:00",
                "required_document": {"id": "rd-1", "code": "degree", "label": "Degree", "label_ur": "ڈگری"},
            },
            {
                "id": "doc-2",
                "required_document_id": "rd-2",
                "file_name": "cnic.jpg",
                "created_at": "2026-10-01T00:00:00+00:00",
                # No Urdu label yet: Urdu falls back to the English one, never an empty label.
                "required_document": {"id": "rd-2", "code": "cnic", "label": "CNIC", "label_ur": None},
            },
        ],
    }


@pytest.mark.parametrize(
    ("header", "labels"),
    [("ur", ["ڈگری", "CNIC"]), ("en", ["Degree", "CNIC"])],
    ids=["urdu", "english"],
)
def test_the_admin_expert_reads_label_documents_in_the_request_language(header, labels):
    """The admin console is localized too (D21): an admin asking in Urdu gets the Urdu label, and English where no
    Urdu label exists yet."""
    app.dependency_overrides[get_current_user] = lambda: ADMIN
    try:
        with (
            patch("app.expert.service.repo.fetch_expert_for_admin_by_id", new=AsyncMock(return_value=_expert_row())),
            patch("app.expert.service.repo.fetch_experts_for_admin", new=AsyncMock(return_value=[_expert_row()])),
        ):
            one = client.get("/api/v1/expert/admin/expert-1", headers={"Accept-Language": header})
            many = client.get("/api/v1/expert/admin", headers={"Accept-Language": header})
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert one.status_code == 200, one.text
    assert many.status_code == 200, many.text
    for body in (one.json(), many.json()[0]):
        refs = [d["required_document"] for d in body["expert_documents"]]
        assert [r["label"] for r in refs] == labels
        # The response shape is unchanged: no label_ur field leaks out.
        assert all(set(r) == {"id", "code", "label"} for r in refs)


EXPERT = AuthenticatedUser(id="expert-1", email="e@x.com", role="expert", access_token="tok-e")


@pytest.mark.parametrize(("header", "label"), [("ur", "ڈگری"), ("en", "Degree")], ids=["urdu", "english"])
def test_the_experts_own_documents_are_labelled_in_the_request_language(header, label):
    """List and upload both pass the request language to the shared document code (D21); only the database edge
    is patched, so the shared labelling itself runs."""
    row = _expert_row()["expert_documents"][0]
    # The document routes admit a pending expert too, so they read the user without the approval check.
    app.dependency_overrides[get_current_user_any_status] = lambda: EXPERT
    try:
        with (
            patch("app.common.application_documents.get_user_scoped_client") as scoped,
            patch("app.expert.service.repo.fetch_own_expert_profile", new=AsyncMock(return_value={"id": "expert-1"})),
        ):
            # The query builder is synchronous until execute(), like the pinned postgrest client.
            query = MagicMock()
            for name in ("table", "select", "eq", "order", "insert", "limit"):
                getattr(query, name).return_value = query
            query.execute = AsyncMock(return_value=type("Response", (), {"data": [dict(row)]})())
            scoped.side_effect = AsyncMock(return_value=query)
            listed = client.get("/api/v1/expert/application/documents", headers={"Accept-Language": header})
            added = client.post(
                "/api/v1/expert/application/documents",
                json={"storage_path": "expert-1/degree.pdf", "file_name": "degree.pdf", "required_document_id": "rd-1"},
                headers={"Accept-Language": header},
            )
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    assert listed.status_code == 200, listed.text
    assert added.status_code == 201, added.text
    assert listed.json()[0]["required_document"] == {"id": "rd-1", "code": "degree", "label": label}
    assert added.json()["required_document"] == {"id": "rd-1", "code": "degree", "label": label}
