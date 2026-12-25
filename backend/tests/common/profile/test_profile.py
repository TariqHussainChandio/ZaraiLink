from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser, get_current_user_any_status
from app.common.errors import AppHTTPException
from app.common.profile import repository as repo
from app.common.profile import service
from app.main import app

client = TestClient(app)

USER = AuthenticatedUser(id="user-1", email="u@x.com", role="farmer", access_token="tok")
ADMIN = AuthenticatedUser(id="admin-1", email="a@x.com", role="admin", access_token="tok-a")


@pytest.mark.asyncio
async def test_update_profile_writes_only_to_callers_own_row():
    with patch("app.common.profile.service.repo.update_profile") as mock_update:
        await service.update_profile(USER, {"full_name": "New Name"})
    mock_update.assert_called_once_with(USER.access_token, USER.id, {"full_name": "New Name"})


@pytest.mark.asyncio
@pytest.mark.parametrize("field", ["full_name", "phone", "street", "city"])
async def test_the_admins_details_are_set_by_the_system(field):
    # D19: the admin changes the password, preferences and (D20) the photo only; the other details are predefined.
    with patch("app.common.profile.service.repo.update_profile") as mock_update, pytest.raises(AppHTTPException) as exc:
        await service.update_profile(ADMIN, {field: "x"})
    assert exc.value.status_code == 403
    mock_update.assert_not_called()


@pytest.mark.asyncio
async def test_the_admin_changes_their_photo():
    # D20: every user changes their own profile photo, the admin included.
    with patch("app.common.profile.service.repo.update_profile") as mock_update:
        await service.update_profile(ADMIN, {"avatar_url": "https://example.test/a.jpg"})
    mock_update.assert_called_once_with(ADMIN.access_token, ADMIN.id, {"avatar_url": "https://example.test/a.jpg"})


@pytest.mark.asyncio
async def test_the_admin_still_changes_a_preference():
    with patch("app.common.profile.service.repo.update_profile") as mock_update:
        await service.update_profile(ADMIN, {"notifications_enabled": False})
    mock_update.assert_called_once_with(ADMIN.access_token, ADMIN.id, {"notifications_enabled": False})


@pytest.mark.asyncio
async def test_the_admin_account_cannot_be_deleted():
    with patch("app.common.profile.service.repo.reauthenticate") as mock_reauth, pytest.raises(AppHTTPException) as exc:
        await service.delete_own_account(ADMIN, "password")
    assert exc.value.status_code == 403
    mock_reauth.assert_not_called()


def test_update_profile_without_authorization_header_is_rejected():
    response = client.patch("/api/v1/profile", json={"full_name": "X"})
    assert response.status_code != 200
    assert response.status_code != 204


def test_update_profile_schema_has_no_role_or_suspension_field():
    from app.common.profile.schemas import ProfileUpdateRequest

    assert "role" not in ProfileUpdateRequest.model_fields
    assert "is_suspended" not in ProfileUpdateRequest.model_fields


class _RefusingRpc:
    """A client whose submit_application() call fails the way PostgREST reports the database's refusal."""

    def __init__(self, code: str, message: str):
        self._error = APIError({"code": code, "message": message})

    def rpc(self, *_args, **_kwargs):
        return self

    async def execute(self):
        raise self._error


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("code", "message", "status", "error_code"),
    [
        ("23514", "The application is missing: business details, Business licence", 409, "application_incomplete"),
        ("23514", "The application is already under review", 409, "invalid_transition"),
        ("42501", "A suspended account cannot send an application", 403, "forbidden"),
    ],
)
async def test_a_refused_submission_says_why(code, message, status, error_code):
    refusing = _RefusingRpc(code, message)
    with (
        patch("app.common.profile.repository.get_user_scoped_client", return_value=refusing),
        pytest.raises(AppHTTPException) as caught,
    ):
        await repo.submit_application("tok")
    assert (caught.value.status_code, caught.value.code) == (status, error_code)
    assert caught.value.detail == message


# --- D21: preferred language and the required documents in the request's language ----------------------------------

DEALER = AuthenticatedUser(id="dealer-1", email="d@x.com", role="dealer", access_token="tok-d")

_DOCUMENT_ROWS = [
    {
        "id": "doc-1",
        "role": "dealer",
        "code": "business_licence",
        "label": "Business licence",
        "label_ur": "کاروباری لائسنس",
        "description": "Your licence to trade in agricultural inputs.",
        "description_ur": "زرعی مداخل کی تجارت کا آپ کا لائسنس۔",
        "is_required": True,
        "active": True,
        "sort_order": 1,
    },
    {
        # An admin has not written the Urdu yet: the English must be shown, never an empty label.
        "id": "doc-2",
        "role": "dealer",
        "code": "other",
        "label": "Other supporting documents",
        "label_ur": None,
        "description": "Anything else that helps the review.",
        "description_ur": "  ",
        "is_required": False,
        "active": True,
        "sort_order": 2,
    },
]


def _get_required_documents(headers: dict[str, str]) -> list[dict]:
    app.dependency_overrides[get_current_user_any_status] = lambda: DEALER
    try:
        with patch("app.common.profile.service.repo.fetch_required_documents", return_value=_DOCUMENT_ROWS):
            response = client.get("/api/v1/profile/application/required-documents", headers=headers)
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    assert response.status_code == 200, response.text
    return response.json()


def test_required_documents_in_urdu_for_an_urdu_request():
    documents = _get_required_documents({"Accept-Language": "ur"})
    assert documents[0]["label"] == "کاروباری لائسنس"
    assert documents[0]["description"] == "زرعی مداخل کی تجارت کا آپ کا لائسنس۔"


def test_required_documents_fall_back_to_english_where_the_urdu_is_missing():
    documents = _get_required_documents({"Accept-Language": "ur-PK"})
    assert documents[1]["label"] == "Other supporting documents"
    assert documents[1]["description"] == "Anything else that helps the review."


@pytest.mark.parametrize("headers", [{"Accept-Language": "en"}, {}])
def test_required_documents_in_english_for_an_english_or_unmarked_request(headers):
    documents = _get_required_documents(headers)
    assert [d["label"] for d in documents] == ["Business licence", "Other supporting documents"]
    assert documents[0]["description"] == "Your licence to trade in agricultural inputs."


def test_required_documents_keep_their_response_shape():
    # D21: the text changes, the shape does not; the Urdu columns are never sent as fields of their own.
    documents = _get_required_documents({"Accept-Language": "ur"})
    assert set(documents[0]) == {"id", "role", "code", "label", "description", "is_required", "active", "sort_order"}


def _patch_profile(body: dict) -> tuple[int, list]:
    app.dependency_overrides[get_current_user_any_status] = lambda: USER
    try:
        with patch("app.common.profile.service.repo.update_profile") as mock_update:
            response = client.patch("/api/v1/profile", json=body)
    finally:
        app.dependency_overrides.pop(get_current_user_any_status, None)
    return response.status_code, mock_update.call_args_list


@pytest.mark.parametrize("language", ["en", "ur"])
def test_preferred_language_is_saved(language):
    status, calls = _patch_profile({"preferred_language": language})
    assert status == 204
    assert [c.args for c in calls] == [(USER.access_token, USER.id, {"preferred_language": language})]


@pytest.mark.parametrize("value", ["fr", "UR", "", None, 1])
def test_an_unknown_or_null_preferred_language_is_refused(value):
    status, calls = _patch_profile({"preferred_language": value})
    assert status == 422
    assert calls == []


def test_an_omitted_preferred_language_is_left_alone():
    status, calls = _patch_profile({"full_name": "New Name"})
    assert status == 204
    assert [c.args for c in calls] == [(USER.access_token, USER.id, {"full_name": "New Name"})]


@pytest.mark.asyncio
async def test_the_admin_picks_their_own_language():
    # The admin's fixed details (D19) do not include the language; the admin reads the app in Urdu too.
    with patch("app.common.profile.service.repo.update_profile") as mock_update:
        await service.update_profile(ADMIN, {"preferred_language": "ur"})
    mock_update.assert_called_once_with(ADMIN.access_token, ADMIN.id, {"preferred_language": "ur"})
