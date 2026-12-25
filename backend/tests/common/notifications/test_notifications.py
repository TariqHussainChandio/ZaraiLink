from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthenticatedUser
from app.common.notifications import repository, service
from app.main import app

client = TestClient(app)

USER = AuthenticatedUser(id="user-1", email="u@x.com", role="buyer", access_token="tok")


@pytest.mark.asyncio
async def test_mark_read_rejects_notification_that_does_not_belong_to_caller():
    # get_notification uses the caller's own RLS-scoped client, so a stranger's notification id
    # simply comes back as None — mark_read must turn that into a 404, not silently no-op.
    with (
        patch("app.common.notifications.service.repo.get_notification", return_value=None),
        pytest.raises(HTTPException) as exc_info,
    ):
        await service.mark_read(USER, "someone-elses-notification")
    assert exc_info.value.status_code == 404


@pytest.mark.asyncio
async def test_mark_read_updates_when_notification_belongs_to_caller():
    with (
        patch("app.common.notifications.service.repo.get_notification", return_value={"id": "n-1"}),
        patch("app.common.notifications.service.repo.mark_read") as mock_mark,
    ):
        await service.mark_read(USER, "n-1")
    mock_mark.assert_called_once_with(USER.access_token, "n-1")


def test_list_notifications_without_authorization_header_is_rejected():
    response = client.get("/api/v1/notifications")
    assert response.status_code != 200


def test_mark_all_read_without_authorization_header_is_rejected():
    response = client.patch("/api/v1/notifications/read-all")
    assert response.status_code != 200
    assert response.status_code != 204


# --- D21: the decision email follows the recipient's saved language -------------------------------------------------
# Only the outer edge is faked: `send_email` (it would send real mail) and the Supabase clients the repository reads.


class _FakeQuery:
    def __init__(self, rows: list[dict]):
        self._rows = rows

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, *_args):
        return self

    def limit(self, *_args):
        return self

    async def execute(self):
        return type("Response", (), {"data": self._rows})()


class _FakeClient:
    def __init__(self, rows: list[dict]):
        self._rows = rows

    def table(self, _name):
        return _FakeQuery(self._rows)


class _FakeAdmin:
    async def get_user_by_id(self, _user_id):
        user = type("User", (), {"email": "applicant@example.test"})()
        return type("UserResponse", (), {"user": user})()


class _FakeServiceClient:
    auth = type("Auth", (), {"admin": _FakeAdmin()})()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("rows", "expected"),
    [
        ([{"full_name": "Ali", "preferred_language": "ur"}], "ur"),
        ([{"full_name": "Ali", "preferred_language": "en"}], "en"),
        ([{"full_name": "Ali", "preferred_language": None}], "en"),
        ([{"full_name": "Ali", "preferred_language": "fr"}], "en"),
        ([{"full_name": "Ali"}], "en"),
        ([], "en"),
    ],
)
async def test_the_recipient_language_is_urdu_only_when_saved_as_ur(rows, expected):
    async def user_client(_token):
        return _FakeClient(rows)

    with (
        patch.object(repository, "get_user_scoped_client", user_client),
        patch.object(repository, "get_service_role_client", lambda: _FakeServiceClient()),
    ):
        email, _name, language = await repository.fetch_recipient("tok", "profile-1")
    assert email == "applicant@example.test"
    assert language == expected


ADMIN = AuthenticatedUser(id="admin-1", email="admin@x.com", role="admin", access_token="admin-tok")


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("language", "subject"),
    [
        ("ur", "آپ کا ZaraiLink ڈیلر اکاؤنٹ منظور ہو گیا ہے"),
        ("en", "Your ZaraiLink dealer account is approved"),
    ],
)
async def test_the_decision_email_is_sent_in_the_recipient_language(language, subject):
    with (
        patch(
            "app.common.notifications.service.repo.fetch_recipient",
            return_value=("ali@example.test", "Ali Khan", language),
        ),
        patch("app.common.notifications.service.send_email", return_value=True) as fake_send,
    ):
        delivered = await service.send_application_decision(ADMIN, "profile-1", "dealer", "approved", None)
    assert delivered is True
    to, sent_subject, text, html = fake_send.call_args.args
    assert to == "ali@example.test"
    assert sent_subject == subject
    assert ('dir="rtl"' in html) is (language == "ur")
    assert "Ali Khan" in text
