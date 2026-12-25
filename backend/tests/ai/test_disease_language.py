"""
The AI report in the request's language (D21, Plan C phase C2).

`Accept-Language: ur` swaps the report's text, never its shape: crop and disease names from `crop_ur`/`disease_ur`,
the advice from the `*_ur` columns only where Urdu advice exists (English otherwise), and the fixed sentences
(disclaimer, unreviewed note, crop-mismatch and fallback advisories) in Urdu. `review_status` follows the language
of the advice actually shown (BR-13), so English advice never borrows the Urdu review and the other way round. The
stored prediction row stays English. Repository and classifier calls are patched as in test_disease_service.py; the
router tests go through the real app so the header reaches the service through the real dependency.
"""

from contextlib import ExitStack, contextmanager
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.ai import service as disease_service
from app.ai.schemas import DiseaseKnowledge, DiseaseReport
from app.auth.dependencies import AuthenticatedUser, get_current_user
from app.main import app

OWNER = AuthenticatedUser(id="owner-1", email="owner@x.com", role="farmer", access_token="owner-token")
CASE = {"id": "case-1", "user_id": OWNER.id, "crop_id": None, "storage_path": f"{OWNER.id}/img.jpg"}
CREATED_AT = "2026-10-01T00:00:00+00:00"

DISCLAIMER_EN = (
    "This is an AI suggestion, not a diagnosis. Confirm it with an agricultural expert before you treat your crop."
)
DISCLAIMER_UR = (
    "یہ مصنوعی ذہانت کا مشورہ ہے، تشخیص نہیں۔ اپنی فصل کا علاج کرنے سے پہلے کسی زرعی ماہر سے اس کی تصدیق کر لیں۔"
)
UNREVIEWED_UR = " اس مشورے کا ابھی کسی زرعی ماہر نے جائزہ نہیں لیا۔"

# As C1 left the table: Urdu names filled, Urdu advice empty, Urdu review pending. English reviewed, so a fallback that
# wrongly took the Urdu status would show "pending_review" and the test below would catch it.
URDU_NAMES_ONLY = {
    "class_label": "Tomato___Late_blight",
    "crop": "Tomato",
    "disease": "Late blight",
    "is_healthy": False,
    "symptoms": ["Dark, water-soaked patches on leaves"],
    "treatment": ["Remove and destroy infected plants"],
    "precautions": ["Avoid overhead irrigation"],
    "advisory": "The pattern may indicate late blight. Consult an agricultural expert.",
    "review_status": "reviewed",
    "reviewed_at": CREATED_AT,
    "updated_at": CREATED_AT,
    "crop_ur": "ٹماٹر",
    "disease_ur": "پچھیتا جھلساؤ",
    "symptoms_ur": [],
    "treatment_ur": [],
    "precautions_ur": [],
    "advisory_ur": None,
    "review_status_ur": "pending_review",
}
# After C1b: Urdu advice written. English still pending and Urdu reviewed, so the status shown must be the Urdu one.
URDU_ADVICE = {
    **URDU_NAMES_ONLY,
    "review_status": "pending_review",
    "symptoms_ur": ["پتوں پر گہرے، پانی بھرے دھبے"],
    "treatment_ur": ["متاثرہ پودے نکال کر تلف کریں"],
    "precautions_ur": ["اوپر سے پانی دینے سے گریز کریں"],
    "advisory_ur": "یہ علامات پچھیتے جھلساؤ کی ہو سکتی ہیں۔ کسی زرعی ماہر سے مشورہ کریں۔",
    "review_status_ur": "reviewed",
}


def _repo(name: str, **kwargs):
    return patch(f"app.ai.service.disease_repository.{name}", new_callable=AsyncMock, **kwargs)


def _fake_insert(**kwargs):
    return {"id": "pred-1", "created_at": CREATED_AT, **kwargs}


@contextmanager
def _predict_path(knowledge: dict | None, raw_class: str = "Tomato___Late_blight"):
    classifier = MagicMock()
    classifier.predict.return_value = (raw_class, 0.91)
    with ExitStack() as stack:
        stack.enter_context(_repo("get_disease_case", return_value=CASE))
        stack.enter_context(_repo("download_case_image", return_value=b"fake-bytes"))
        stack.enter_context(_repo("get_knowledge", return_value=knowledge))
        insert = stack.enter_context(_repo("insert_prediction", side_effect=_fake_insert))
        stack.enter_context(_repo("set_case_status"))
        stack.enter_context(patch("app.ai.service.get_classifier", return_value=classifier))
        yield insert


async def _predict(knowledge: dict | None, language, chosen_crop: str | None = None, raw_class="Tomato___Late_blight"):
    with _predict_path(knowledge, raw_class) as insert:
        result = await disease_service.predict(OWNER, CASE["id"], chosen_crop, language)
    return result, insert


# --------------------------------------------------------------------------- predict


@pytest.mark.asyncio
async def test_urdu_request_with_urdu_advice_gets_urdu_text_and_the_urdu_review_status():
    result, _ = await _predict(URDU_ADVICE, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.crop == "ٹماٹر"
    assert report.disease == "پچھیتا جھلساؤ"
    assert report.predicted_disease == "ٹماٹر — پچھیتا جھلساؤ"
    assert report.symptoms == URDU_ADVICE["symptoms_ur"]
    assert report.treatment == URDU_ADVICE["treatment_ur"]
    assert report.precautions == URDU_ADVICE["precautions_ur"]
    assert report.advisory == URDU_ADVICE["advisory_ur"]
    # English is pending, Urdu reviewed: the status is the one of the advice shown (BR-13).
    assert report.review_status == "reviewed"
    assert report.disclaimer == DISCLAIMER_UR
    # Numbers and identifiers are not text: unchanged.
    assert report.class_label == "Tomato___Late_blight"
    assert report.confidence_score == 0.91
    assert report.confidence_band == "confident"


@pytest.mark.asyncio
async def test_urdu_request_without_urdu_advice_falls_back_to_english_advice_and_english_status():
    result, _ = await _predict(URDU_NAMES_ONLY, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.crop == "ٹماٹر"
    assert report.disease == "پچھیتا جھلساؤ"
    assert report.symptoms == URDU_NAMES_ONLY["symptoms"]
    assert report.treatment == URDU_NAMES_ONLY["treatment"]
    assert report.precautions == URDU_NAMES_ONLY["precautions"]
    assert report.advisory == URDU_NAMES_ONLY["advisory"]
    # The English advice is reviewed; the pending Urdu review must not leak onto it.
    assert report.review_status == "reviewed"
    assert report.disclaimer == DISCLAIMER_UR


@pytest.mark.asyncio
async def test_urdu_fallback_to_unreviewed_english_advice_carries_the_urdu_unreviewed_note():
    result, _ = await _predict({**URDU_NAMES_ONLY, "review_status": "pending_review"}, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.review_status == "pending_review"
    assert report.disclaimer == DISCLAIMER_UR + UNREVIEWED_UR


@pytest.mark.asyncio
async def test_unreviewed_urdu_advice_is_shown_as_unreviewed_even_when_english_is_reviewed():
    result, _ = await _predict({**URDU_ADVICE, "review_status": "reviewed", "review_status_ur": "pending_review"}, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.advisory == URDU_ADVICE["advisory_ur"]
    assert report.review_status == "pending_review"
    assert report.disclaimer == DISCLAIMER_UR + UNREVIEWED_UR


@pytest.mark.asyncio
async def test_urdu_advice_with_an_empty_urdu_list_is_reviewed_only_if_both_languages_are():
    # Urdu advisory written but no Urdu symptoms yet: symptoms fall back to English (whole list, never mixed), and the
    # report mixes two reviews, so it is "reviewed" only when both are.
    mixed = {**URDU_ADVICE, "symptoms_ur": [" "]}
    result, _ = await _predict(mixed, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.symptoms == URDU_ADVICE["symptoms"]
    assert report.treatment == URDU_ADVICE["treatment_ur"]
    assert report.review_status == "pending_review"  # English pending
    result, _ = await _predict({**mixed, "review_status": "reviewed"}, "ur")
    assert result["report"]["review_status"] == "reviewed"


@pytest.mark.parametrize("language", ["en", None])
@pytest.mark.asyncio
async def test_english_or_default_request_is_unchanged_english(language):
    if language is None:
        with _predict_path(URDU_ADVICE):
            result = await disease_service.predict(OWNER, CASE["id"], None)
    else:
        result, _ = await _predict(URDU_ADVICE, language)
    report = DiseaseReport.model_validate(result["report"])
    assert report.crop == "Tomato"
    assert report.disease == "Late blight"
    assert report.predicted_disease == "Tomato — Late blight"
    assert report.advisory == URDU_ADVICE["advisory"]
    assert report.symptoms == URDU_ADVICE["symptoms"]
    assert report.review_status == "pending_review"  # the English status
    assert report.disclaimer.startswith(DISCLAIMER_EN)


@pytest.mark.asyncio
async def test_an_urdu_request_stores_the_english_text_only():
    result, insert = await _predict(URDU_ADVICE, "ur")
    insert.assert_awaited_once()
    stored = insert.await_args.kwargs
    assert stored["predicted_disease"] == "Tomato — Late blight"
    assert stored["description"] == URDU_ADVICE["advisory"]
    assert stored["recommended_actions"] == URDU_ADVICE["treatment"]
    # The flat fields are the stored row, as history; only the report is localized.
    assert result["predicted_disease"] == "Tomato — Late blight"


@pytest.mark.asyncio
async def test_crop_mismatch_advisory_is_in_urdu_with_the_urdu_crop_name():
    result, _ = await _predict(URDU_ADVICE, "ur", chosen_crop="potato")
    assert result["crop_matches"] is False
    report = DiseaseReport.model_validate(result["report"])
    assert (report.symptoms, report.treatment, report.precautions) == ([], [], [])
    assert report.advisory == (
        "یہ تصویر ٹماٹر کی لگتی ہے، اس فصل کی نہیں جو آپ نے چنی تھی۔ درست فصل کی تصویر دوبارہ لیں، یا کسی زرعی ماہر "
        "سے اسے دیکھنے کو کہیں۔"
    )
    assert report.disclaimer.startswith(DISCLAIMER_UR)
    # `predicted_crop` is the /disease/crops entry; the app keeps its own Urdu crop map for it.
    assert result["predicted_crop"] == {"key": "tomato", "name": "Tomato"}


@pytest.mark.asyncio
async def test_crop_mismatch_without_a_knowledge_row_uses_the_english_crop_name_in_the_urdu_sentence():
    result, _ = await _predict(None, "ur", chosen_crop="potato")
    assert result["report"]["advisory"].startswith("یہ تصویر Tomato کی لگتی ہے")


@pytest.mark.asyncio
async def test_a_class_without_knowledge_gets_the_urdu_fallback_advisory():
    result, insert = await _predict(None, "ur")
    report = DiseaseReport.model_validate(result["report"])
    assert report.advisory.startswith("ہماری مصنوعی ذہانت نے اس فصل میں")
    assert report.review_status == "pending_review"
    assert report.disclaimer == DISCLAIMER_UR + UNREVIEWED_UR
    assert insert.await_args.kwargs["description"].startswith("Our AI has flagged")  # stored in English


# --------------------------------------------------------------------------- the router passes the header through

CALLER = AuthenticatedUser(id=OWNER.id, email=None, role="farmer", access_token="test-token")


@pytest.fixture
def farmer_client():
    app.dependency_overrides[get_current_user] = lambda: CALLER
    yield TestClient(app)
    app.dependency_overrides.clear()


def _case_row() -> dict:
    prediction = {
        "id": "pred-1",
        "disease_case_id": CASE["id"],
        "predicted_disease": "Tomato — Late blight",
        "confidence_score": 0.9,
        "description": "stored text",
        "recommended_actions": [],
        "model_version": "v1",
        "created_at": CREATED_AT,
    }
    return {
        **CASE,
        "created_at": CREATED_AT,
        "crop": None,
        "status": "predicted",
        "failure_reason": None,
        "prediction": [prediction],
    }


@pytest.mark.parametrize(
    ("headers", "crop", "advisory"),
    [
        ({"Accept-Language": "ur"}, "ٹماٹر", URDU_ADVICE["advisory_ur"]),
        ({"Accept-Language": "ur-PK, en;q=0.5"}, "ٹماٹر", URDU_ADVICE["advisory_ur"]),
        ({"Accept-Language": "en"}, "Tomato", URDU_ADVICE["advisory"]),
        ({}, "Tomato", URDU_ADVICE["advisory"]),
    ],
)
def test_get_case_answers_in_the_header_language(farmer_client, headers, crop, advisory):
    with (
        _repo("get_case_with_prediction_as_user", return_value=_case_row()),
        _repo("list_knowledge_as_user", return_value=[URDU_ADVICE]),
        _repo("create_signed_url", return_value="https://example.supabase.co/signed"),
    ):
        response = farmer_client.get(f"/api/v1/disease/cases/{CASE['id']}", headers=headers)
    assert response.status_code == 200, response.text
    report = response.json()["report"]
    assert report["crop"] == crop
    assert report["advisory"] == advisory


def test_predict_answers_in_urdu_through_the_rate_limited_route(farmer_client):
    with _predict_path(URDU_ADVICE):
        response = farmer_client.post(
            "/api/v1/disease/predict",
            json={"disease_case_id": CASE["id"]},
            headers={"Accept-Language": "ur"},
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["report"]["disease"] == "پچھیتا جھلساؤ"
    assert body["report"]["disclaimer"] == DISCLAIMER_UR
    assert body["predicted_disease"] == "Tomato — Late blight"  # the stored row


def test_knowledge_list_answers_in_urdu_with_the_same_shape(farmer_client):
    with _repo("list_knowledge_as_user", return_value=[URDU_ADVICE, URDU_NAMES_ONLY]):
        response = farmer_client.get("/api/v1/disease/knowledge", headers={"Accept-Language": "ur"})
    assert response.status_code == 200, response.text
    rows = [DiseaseKnowledge.model_validate(row) for row in response.json()]
    assert set(response.json()[0]) == set(DiseaseKnowledge.model_fields)  # no `*_ur` field leaks into the shape
    assert rows[0].advisory == URDU_ADVICE["advisory_ur"]
    assert rows[0].review_status == "reviewed"
    assert rows[1].crop == "ٹماٹر"
    assert rows[1].advisory == URDU_NAMES_ONLY["advisory"]
    assert rows[1].review_status == "reviewed"  # English advice, English status
