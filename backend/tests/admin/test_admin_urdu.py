"""Plan C admin extension (D21): the admin edits English and Urdu side by side and signs off the Urdu advice alone.

Unit level: the repository is patched, so these prove the API shape, the validation, the per-language review rules and
the role check. The audit rows these writes leave are written by the tables' own triggers (audit_required_documents,
audit_disease_knowledge) and are proven against the real database in
tests/integration/smoke/test_smoke_admin_audit.py (test_urdu_edits_and_the_urdu_review_are_audited)."""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.admin import service
from app.auth.dependencies import AuthenticatedUser, get_current_user
from app.main import app

client = TestClient(app)

ADMIN = AuthenticatedUser(id="admin-1", email="a@x.com", role="admin", access_token="tok")
FARMER = AuthenticatedUser(id="farmer-1", email="f@x.com", role="farmer", access_token="tok2")

DOCUMENT = {
    "id": "doc-1",
    "role": "dealer",
    "code": "cnic",
    "label": "CNIC",
    "description": "Both sides",
    "label_ur": "شناختی کارڈ",
    "description_ur": "دونوں رخ",
    "is_required": True,
    "active": True,
    "sort_order": 0,
}

ENTRY = {
    "class_label": "Tomato___Early_blight",
    "crop": "Tomato",
    "disease": "Early blight",
    "is_healthy": False,
    "symptoms": ["Brown rings"],
    "treatment": ["Remove leaves"],
    "precautions": ["Rotate crops"],
    "advisory": "Remove affected leaves.",
    "review_status": "reviewed",
    "reviewed_by": "admin-0",
    "reviewed_at": "2026-10-01T00:00:00+00:00",
    "crop_ur": "ٹماٹر",
    "disease_ur": "اگیتا جھلساؤ",
    "symptoms_ur": ["بھورے دائرے"],
    "treatment_ur": ["متاثرہ پتے توڑ دیں"],
    "precautions_ur": ["فصلوں کا ہیر پھیر"],
    "advisory_ur": "متاثرہ پتے ہٹا دیں۔",
    "review_status_ur": "reviewed",
    "updated_at": "2026-10-01T00:00:00+00:00",
}


@pytest.fixture
def as_user():
    def _set(user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    yield _set
    app.dependency_overrides.pop(get_current_user, None)


# --- required documents: label_ur and description_ur


def test_the_admin_list_carries_both_languages_raw_whatever_the_request_language(as_user):
    as_user(ADMIN)
    with patch("app.admin.service.repo.fetch_required_documents", new=AsyncMock(return_value=[DOCUMENT])):
        response = client.get("/api/v1/admin/required-documents", headers={"Accept-Language": "ur"})
    assert response.status_code == 200, response.text
    row = response.json()[0]
    # Raw, not picked: the English stays English in an Urdu request, so the edit form never saves Urdu into English.
    assert row["label"] == "CNIC"
    assert row["label_ur"] == "شناختی کارڈ"
    assert row["description_ur"] == "دونوں رخ"


def test_creating_a_document_with_urdu_text_round_trips(as_user):
    as_user(ADMIN)
    body = {"role": "dealer", "code": "cnic", "label": "CNIC", "label_ur": "شناختی کارڈ", "description_ur": "دونوں رخ"}
    with patch("app.admin.service.repo.create_required_document", new=AsyncMock(return_value=DOCUMENT)) as create:
        response = client.post("/api/v1/admin/required-documents", json=body)
    assert response.status_code == 201, response.text
    fields = create.await_args.args[1]
    assert fields["label_ur"] == "شناختی کارڈ"
    assert fields["description_ur"] == "دونوں رخ"
    assert response.json()["label_ur"] == "شناختی کارڈ"


def test_an_urdu_label_can_be_changed_or_cleared(as_user):
    as_user(ADMIN)
    with patch("app.admin.service.repo.update_required_document", new=AsyncMock(return_value=DOCUMENT)) as update:
        changed = client.patch("/api/v1/admin/required-documents/doc-1", json={"label_ur": "قومی شناختی کارڈ"})
        cleared = client.patch(
            "/api/v1/admin/required-documents/doc-1", json={"label_ur": None, "description_ur": None}
        )
    assert changed.status_code == 200, changed.text
    assert cleared.status_code == 200, cleared.text
    assert update.await_args_list[0].args[2] == {"label_ur": "قومی شناختی کارڈ"}
    # null is "not translated": it is sent to the database, which falls back to the English for the applicant.
    assert update.await_args_list[1].args[2] == {"label_ur": None, "description_ur": None}


@pytest.mark.parametrize("label_ur", ["ک", "  ک  ", "ک" * 121])
def test_a_short_or_long_urdu_label_is_a_422_before_any_write(as_user, label_ur):
    as_user(ADMIN)
    with patch("app.admin.service.repo.update_required_document", new=AsyncMock()) as update:
        response = client.patch("/api/v1/admin/required-documents/doc-1", json={"label_ur": label_ur})
    assert response.status_code == 422, response.text
    update.assert_not_awaited()


def test_urdu_document_text_is_trimmed_and_blank_clears_it(as_user):
    """Verifier L1: like a category's and a unit's Urdu name, padded text is stored trimmed and empty or space-only
    text is stored as null ("not translated"), so the applicant falls back to the English."""
    as_user(ADMIN)
    with patch("app.admin.service.repo.update_required_document", new=AsyncMock(return_value=DOCUMENT)) as update:
        padded = client.patch(
            "/api/v1/admin/required-documents/doc-1",
            json={"label_ur": "  شناختی کارڈ ", "description_ur": " دونوں رخ  "},
        )
        blank = client.patch("/api/v1/admin/required-documents/doc-1", json={"label_ur": "   ", "description_ur": "  "})
        empty = client.patch("/api/v1/admin/required-documents/doc-1", json={"label_ur": "", "description_ur": ""})
    assert padded.status_code == blank.status_code == empty.status_code == 200
    assert update.await_args_list[0].args[2] == {"label_ur": "شناختی کارڈ", "description_ur": "دونوں رخ"}
    assert update.await_args_list[1].args[2] == {"label_ur": None, "description_ur": None}
    assert update.await_args_list[2].args[2] == {"label_ur": None, "description_ur": None}

    with patch("app.admin.service.repo.create_required_document", new=AsyncMock(return_value=DOCUMENT)) as create:
        created = client.post(
            "/api/v1/admin/required-documents",
            json={
                "role": "dealer",
                "code": "cnic",
                "label": "CNIC",
                "label_ur": " شناختی کارڈ ",
                "description_ur": " ",
            },
        )
    assert created.status_code == 201, created.text
    assert create.await_args.args[1]["label_ur"] == "شناختی کارڈ"
    assert create.await_args.args[1]["description_ur"] is None


def test_a_long_urdu_description_is_a_422(as_user):
    as_user(ADMIN)
    with patch("app.admin.service.repo.create_required_document", new=AsyncMock()) as create:
        response = client.post(
            "/api/v1/admin/required-documents",
            json={"role": "dealer", "code": "cnic", "label": "CNIC", "description_ur": "ک" * 501},
        )
    assert response.status_code == 422
    create.assert_not_awaited()


def test_a_non_admin_cannot_write_urdu_document_text(as_user):
    as_user(FARMER)
    with patch("app.admin.service.repo.update_required_document", new=AsyncMock()) as update:
        response = client.patch("/api/v1/admin/required-documents/doc-1", json={"label_ur": "شناختی کارڈ"})
    assert response.status_code == 403
    update.assert_not_awaited()


# --- disease knowledge: the Urdu fields


def test_the_knowledge_entry_carries_the_urdu_fields_and_their_review_state(as_user):
    as_user(ADMIN)
    with patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=ENTRY)):
        response = client.get(
            f"/api/v1/admin/disease-knowledge/{ENTRY['class_label']}", headers={"Accept-Language": "ur"}
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["advisory"] == ENTRY["advisory"]  # raw English, even in an Urdu request
    assert body["advisory_ur"] == ENTRY["advisory_ur"]
    assert body["symptoms_ur"] == ENTRY["symptoms_ur"]
    assert body["review_status_ur"] == "reviewed"


def test_an_urdu_field_sent_to_the_patch_route_reaches_the_service(as_user):
    as_user(ADMIN)
    with patch("app.admin.router.service.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update:
        response = client.patch(
            "/api/v1/admin/disease-knowledge/X", json={"advisory_ur": "نیا متن", "symptoms_ur": ["پیلے دھبے"]}
        )
    assert response.status_code == 200, response.text
    update.assert_awaited_once_with(ADMIN, "X", {"advisory_ur": "نیا متن", "symptoms_ur": ["پیلے دھبے"]})


def test_review_status_ur_cannot_be_set_through_the_patch_route(as_user):
    as_user(ADMIN)
    with patch("app.admin.router.service.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update:
        client.patch("/api/v1/admin/disease-knowledge/X", json={"advisory_ur": "متن", "review_status_ur": "reviewed"})
    # The review state is not a field of the update: only the review route signs Urdu advice off.
    assert update.await_args.args[2] == {"advisory_ur": "متن"}


def test_urdu_advice_is_stored_trimmed_line_by_line(as_user):
    """Verifier L2: padded Urdu text and padded list lines are stored trimmed, not as sent."""
    as_user(ADMIN)
    with patch("app.admin.router.service.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update:
        response = client.patch(
            "/api/v1/admin/disease-knowledge/X",
            json={
                "crop_ur": " ٹماٹر ",
                "disease_ur": "  اگیتا جھلساؤ",
                "advisory_ur": "متاثرہ پتے ہٹا دیں۔  ",
                "symptoms_ur": ["  بھورے دائرے ", "پیلے پتے "],
                "treatment_ur": [" متاثرہ پتے توڑ دیں"],
            },
        )
    assert response.status_code == 200, response.text
    update.assert_awaited_once_with(
        ADMIN,
        "X",
        {
            "crop_ur": "ٹماٹر",
            "disease_ur": "اگیتا جھلساؤ",
            "advisory_ur": "متاثرہ پتے ہٹا دیں۔",
            "symptoms_ur": ["بھورے دائرے", "پیلے پتے"],
            "treatment_ur": ["متاثرہ پتے توڑ دیں"],
        },
    )


@pytest.mark.parametrize(
    "body",
    [
        {"advisory_ur": "   "},
        {"crop_ur": " "},
        {"symptoms_ur": ["ٹھیک", " "]},
        {"symptoms_ur": None},
        {"disease_ur": " " + "ب" * 201},
    ],
)
def test_blank_urdu_text_or_a_null_urdu_list_is_a_422(as_user, body):
    as_user(ADMIN)
    with patch("app.admin.service.repo.update_disease_knowledge", new=AsyncMock()) as update:
        response = client.patch("/api/v1/admin/disease-knowledge/X", json=body)
    assert response.status_code == 422, response.text
    update.assert_not_awaited()


@pytest.mark.asyncio
async def test_an_urdu_edit_reopens_only_the_urdu_review():
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=ENTRY)),
        patch("app.admin.service.repo.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update,
    ):
        # The form sends both languages; only the Urdu advisory differs from what is stored.
        await service.update_disease_knowledge(
            ADMIN, ENTRY["class_label"], {"advisory": ENTRY["advisory"], "advisory_ur": "نیا متن"}
        )
    assert update.await_args.args[2] == {
        "advisory": ENTRY["advisory"],
        "advisory_ur": "نیا متن",
        "review_status_ur": "pending_review",
    }


@pytest.mark.asyncio
async def test_an_english_edit_keeps_the_urdu_review():
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=ENTRY)),
        patch("app.admin.service.repo.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update,
    ):
        await service.update_disease_knowledge(
            ADMIN, ENTRY["class_label"], {"advisory": "New text", "advisory_ur": ENTRY["advisory_ur"]}
        )
    fields = update.await_args.args[2]
    assert fields["review_status"] == "pending_review"
    assert "review_status_ur" not in fields


@pytest.mark.asyncio
async def test_saving_unchanged_text_keeps_both_reviews():
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=ENTRY)),
        patch("app.admin.service.repo.update_disease_knowledge", new=AsyncMock(return_value=ENTRY)) as update,
    ):
        await service.update_disease_knowledge(
            ADMIN, ENTRY["class_label"], {"advisory": ENTRY["advisory"], "symptoms_ur": ENTRY["symptoms_ur"]}
        )
    fields = update.await_args.args[2]
    assert "review_status" not in fields
    assert "review_status_ur" not in fields


# --- the Urdu review route


def test_the_admin_signs_off_the_urdu_advice(as_user):
    as_user(ADMIN)
    pending = {**ENTRY, "review_status_ur": "pending_review"}
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=pending)),
        patch("app.admin.service.repo.review_disease_knowledge_urdu", new=AsyncMock(return_value=ENTRY)) as review,
        patch("app.admin.service.repo.update_disease_knowledge", new=AsyncMock()) as english_write,
    ):
        response = client.post(f"/api/v1/admin/disease-knowledge/{ENTRY['class_label']}/review-urdu")
    assert response.status_code == 200, response.text
    assert response.json()["review_status_ur"] == "reviewed"
    review.assert_awaited_once_with(ADMIN.access_token, ENTRY["class_label"])
    english_write.assert_not_awaited()  # the English review is untouched


@pytest.mark.parametrize("advisory_ur", [None, "", "   "])
def test_the_urdu_review_is_refused_while_there_is_no_urdu_advice(as_user, advisory_ur):
    as_user(ADMIN)
    untranslated = {**ENTRY, "advisory_ur": advisory_ur, "review_status_ur": "pending_review"}
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=untranslated)),
        patch("app.admin.service.repo.review_disease_knowledge_urdu", new=AsyncMock()) as review,
    ):
        response = client.post(f"/api/v1/admin/disease-knowledge/{ENTRY['class_label']}/review-urdu")
    assert response.status_code == 409, response.text
    review.assert_not_awaited()


def test_the_urdu_review_of_a_missing_class_is_a_404(as_user):
    as_user(ADMIN)
    with (
        patch("app.admin.service.repo.fetch_disease_knowledge_entry", new=AsyncMock(return_value=None)),
        patch("app.admin.service.repo.review_disease_knowledge_urdu", new=AsyncMock()) as review,
    ):
        response = client.post("/api/v1/admin/disease-knowledge/Nope/review-urdu")
    assert response.status_code == 404
    review.assert_not_awaited()


def test_a_farmer_cannot_review_the_urdu_advice(as_user):
    as_user(FARMER)
    with patch("app.admin.service.repo.review_disease_knowledge_urdu", new=AsyncMock()) as review:
        response = client.post(f"/api/v1/admin/disease-knowledge/{ENTRY['class_label']}/review-urdu")
        edit = client.patch("/api/v1/admin/disease-knowledge/X", json={"advisory_ur": "متن"})
    assert response.status_code == 403
    assert edit.status_code == 403
    review.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_check_violation_from_the_database_is_a_409_not_a_500():
    from postgrest.exceptions import APIError

    from app.admin import repository

    failing = MagicMock()  # the query builder is synchronous; only execute() is awaited
    failing.table.return_value.update.return_value.eq.return_value.execute = AsyncMock(
        side_effect=APIError({"code": "23514", "message": "disease_knowledge_urdu_reviewed_has_text"})
    )
    with (
        patch("app.admin.repository.get_user_scoped_client", new=AsyncMock(return_value=failing)),
        pytest.raises(HTTPException) as exc_info,
    ):
        await repository.review_disease_knowledge_urdu("tok", "X")
    assert getattr(exc_info.value, "status_code", None) == 409


# --- dealer applications follow the admin's language (D21)


def test_the_dealer_queue_and_detail_routes_read_the_request_language(as_user):
    as_user(ADMIN)
    with (
        patch("app.admin.router.service.fetch_dealer_applications", new=AsyncMock(return_value=[])) as queue,
        patch(
            "app.admin.router.service.fetch_dealer_application", new=AsyncMock(side_effect=HTTPException(404))
        ) as one,
    ):
        client.get("/api/v1/admin/dealer-applications", headers={"Accept-Language": "ur"})
        client.get("/api/v1/admin/dealer-applications/d-1", headers={"Accept-Language": "ur-PK"})
        client.get("/api/v1/admin/dealer-applications")
    assert queue.await_args_list[0].args == (ADMIN, "pending", "ur")
    assert one.await_args.args == (ADMIN, "d-1", "ur")
    assert queue.await_args_list[1].args == (ADMIN, "pending", "en")


@pytest.mark.asyncio
async def test_the_admin_service_hands_the_language_to_the_dealer_module():
    with (
        patch("app.admin.service.dealer_service.fetch_applications_for_admin", new=AsyncMock(return_value=[])) as queue,
        patch("app.admin.service.dealer_service.fetch_application_for_admin", new=AsyncMock(return_value={})) as one,
    ):
        await service.fetch_dealer_applications(ADMIN, "pending", "ur")
        await service.fetch_dealer_application(ADMIN, "d-1", "ur")
    queue.assert_awaited_once_with(ADMIN, "pending", "ur")
    one.assert_awaited_once_with(ADMIN, "d-1", "ur")
