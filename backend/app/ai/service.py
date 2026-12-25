"""Disease advisory logic: create cases, run the model on the photo, and build the advisory report."""

import asyncio
import re

import httpx
from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from storage3.exceptions import StorageApiError
from storage3.utils import StorageException

from app.ai import repository as disease_repository
from app.ai.engine import ModelUnavailableError, get_classifier
from app.ai.schemas import LOW_CONFIDENCE_THRESHOLD
from app.auth.dependencies import AuthenticatedUser
from app.common.language import Language, pick, pick_list
from app.config.settings import settings

# Security fix C2: the server used to fetch whatever URL the client sent (a blind SSRF, confirmed
# by the first security baseline). The image now always comes from our own private storage bucket, addressed
# by a path the caller must own — never a client-chosen host. Every failure in that path (object
# missing, too large, not a real image) maps to this one generic message, so a response can never
# be used to tell those cases apart from the outside.
_IMAGE_FETCH_ERROR = "Could not process the case image."
_MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB, matches the disease-images bucket's file_size_limit

# How long a signed photo link stays valid. Access to a case is re-checked through row-level security on every case
# fetch (an expert loses it the moment their consultation is rejected or closed), but a link already handed out keeps
# working until it expires. A short life limits how long a link outlives a revoked access; the app refetches the case
# when the result screen opens or regains focus, so a link that has expired is replaced (A6 verification).
_SIGNED_URL_SECONDS = 600

# BR-13: every AI result is advisory and routes to an expert, so every report carries this text, whatever the
# confidence. The second sentence is added while the knowledge text is still a draft (plan A6: every row starts
# `pending_review` until an agronomist reviews it and the admin marks it `reviewed`).
_DISCLAIMER = (
    "This is an AI suggestion, not a diagnosis. Confirm it with an agricultural expert before you treat your crop."
)
_UNREVIEWED_NOTE = " This advice has not yet been reviewed by an agricultural expert."

# D21 (Plan C phase C2): the same fixed sentences in Urdu, for a request sent with `Accept-Language: ur`. They are the
# app's own words, not knowledge-base advice, so they live here like their English originals; the per-class advice
# itself comes only from the `*_ur` columns of disease_knowledge (see _localized_knowledge).
_DISCLAIMER_UR = (
    "یہ مصنوعی ذہانت کا مشورہ ہے، تشخیص نہیں۔ اپنی فصل کا علاج کرنے سے پہلے کسی زرعی ماہر سے اس کی تصدیق کر لیں۔"
)
_UNREVIEWED_NOTE_UR = " اس مشورے کا ابھی کسی زرعی ماہر نے جائزہ نہیں لیا۔"

# Shown only when the model emits a label with no `disease_knowledge` row (the migration seeds all 38 classes, so
# this means the table and class_names.json have drifted). Still a real, advisory answer, never an empty one.
_FALLBACK_ADVISORY = (
    "Our AI has flagged a possible issue with this crop, but reviewed guidance for this condition is not available "
    "yet. Consult an agricultural expert to confirm the diagnosis and get a treatment plan."
)
_FALLBACK_ADVISORY_UR = (
    "ہماری مصنوعی ذہانت نے اس فصل میں کسی ممکنہ مسئلے کی نشاندہی کی ہے، لیکن اس بیماری کے لیے جانچی ہوئی رہنمائی "
    "ابھی دستیاب نہیں۔ تشخیص کی تصدیق اور علاج کے طریقے کے لیے کسی زرعی ماہر سے مشورہ کریں۔"
)

# The short reasons stored in disease_cases.failure_reason: shown to the owner, so never a path or a stack trace.
_FAILURE_MODEL_UNAVAILABLE = "model_unavailable"
_FAILURE_IMAGE = "image_unprocessable"

# D16: when the photo looks like another crop than the one the farmer chose, no treatment is given for it.
_CROP_MISMATCH_ADVISORY = (
    "This photo looks like {crop}, not the crop you chose. Retake the photo of the right crop, or ask an "
    "agricultural expert to look at it."
)
_CROP_MISMATCH_ADVISORY_UR = (
    "یہ تصویر {crop} کی لگتی ہے، اس فصل کی نہیں جو آپ نے چنی تھی۔ درست فصل کی تصویر دوبارہ لیں، یا کسی زرعی ماہر "
    "سے اسے دیکھنے کو کہیں۔"
)

# Lane rule: an AI outage is a clear 503 confined to this module; nothing else in the marketplace depends on it.
_MODEL_UNAVAILABLE_DETAIL = "The AI advisory is temporarily unavailable. Please try again later."

# D16: the scan offers only the crops the model was trained on. The list is derived from the model's own
# class list (model_metadata.json via settings.model_classes, which checkpoints/class_names.json mirrors; a test
# keeps the two equal), so a retrained model changes the offer with no code edit. Only the farmer-facing names
# of three taxonomy strings are curated; every other crop uses its taxonomy name as is.
_CROP_DISPLAY_NAMES = {
    "Corn_(maize)": "Maize",
    "Pepper,_bell": "Bell pepper",
    "Cherry_(including_sour)": "Cherry",
}


# Turns a model class like "Corn_(maize)___Common_rust" into a crop key and display name.
def _crop_of_class(raw_class: str) -> dict[str, str]:
    crop_part = raw_class.partition("___")[0]
    name = _CROP_DISPLAY_NAMES.get(crop_part) or crop_part.replace("_", " ").strip()
    return {"key": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-"), "name": name}


def supported_crops() -> list[dict[str, str]]:
    """The crops the model knows, as `{key, name}` sorted by name (the scan screen's only crop choices)."""
    unique = {crop["key"]: crop for crop in map(_crop_of_class, settings.model_classes)}
    return sorted(unique.values(), key=lambda crop: crop["name"])


def _label(crop: str, disease: str) -> str:
    """The farmer-facing name, "Crop — Disease", built from the knowledge row rather than parsed from the raw label."""
    return f"{crop} — {disease}"


def _match_key(text: str) -> str:
    """Letters and digits only, lower case.

    A stored prediction keeps only its display name (disease_predictions has no class_label column), and rows written
    before A6 used a name derived mechanically from the raw label ("Corn (maize) — Cercospora leaf spot Gray leaf
    spot"). Reducing that old name and the raw label, or the new "Crop — Disease" name and the knowledge row's crop
    and disease, to this key finds the knowledge row either way."""
    return "".join(ch for ch in text.lower() if ch.isalnum())


# Indexes knowledge rows by their class label and by crop + disease, for lookup.
def _index_knowledge(rows: list[dict]) -> dict[str, dict]:
    index: dict[str, dict] = {}
    for row in rows:
        index[_match_key(row["class_label"])] = row
        index[_match_key(row["crop"] + row["disease"])] = row
    return index


# Splits a raw model label into crop and disease names.
def _fallback_names(class_label: str) -> tuple[str, str]:
    # The raw model label is "<Crop>___<Disease>" (class_names.json); used only when no knowledge row exists.
    crop, _, disease = class_label.partition("___")
    return crop.replace("_", " ").strip() or class_label, disease.replace("_", " ").strip() or class_label


def _localized_knowledge(row: dict, language: Language) -> dict:
    """A `disease_knowledge` row with its English text fields replaced by the Urdu ones the request may use (D21).

    Names (crop, disease) take the Urdu value whenever it exists: C1 filled them for every class. Advice (advisory,
    symptoms, treatment, precautions) takes the Urdu value only where the Urdu column holds text and falls back to the
    English one field by field, never item by item (`pick_list`).

    `review_status` then describes the advice actually returned (BR-13). The English and Urdu texts are reviewed
    separately (`review_status`, `review_status_ur`), so the result is `reviewed` only when every advice field shown
    comes from a reviewed language: all-English advice keeps the English status, all-Urdu advice the Urdu status, and
    a mix is reviewed only if both are. The names are not advice and do not count, as before D21. An English request
    gets the row unchanged."""
    if language != "ur":
        return row
    used_english = used_urdu = False

    def advice_list(field: str) -> list[str]:
        nonlocal used_english, used_urdu
        english = list(row.get(field) or [])
        urdu = row.get(f"{field}_ur")
        chosen = pick_list(english, urdu, language)
        if chosen is urdu:
            used_urdu = True
        elif english:
            used_english = True
        return list(chosen)

    symptoms, treatment, precautions = advice_list("symptoms"), advice_list("treatment"), advice_list("precautions")
    advisory = pick(row["advisory"], row.get("advisory_ur"), language)
    if advisory is row["advisory"]:
        used_english = True
    else:
        used_urdu = True
    reviewed = (not used_english or row["review_status"] == "reviewed") and (
        not used_urdu or row.get("review_status_ur") == "reviewed"
    )
    return {
        **row,
        "crop": pick(row["crop"], row.get("crop_ur"), language),
        "disease": pick(row["disease"], row.get("disease_ur"), language),
        "symptoms": symptoms,
        "treatment": treatment,
        "precautions": precautions,
        "advisory": advisory,
        "review_status": "reviewed" if reviewed else "pending_review",
    }


def build_report(
    prediction: dict, knowledge: dict | None, class_label: str | None = None, language: Language = "en"
) -> dict:
    """The AI report (schemas.DiseaseReport) for one stored prediction and its knowledge row, if any.

    Without a knowledge row the report keeps the stored description as its advisory, has empty lists, and is marked
    unreviewed, so the farmer is never shown unreviewed text as if it had been reviewed.

    `language` changes only the report's text (D21): the names, the advice where Urdu advice exists, and the fixed
    sentences. The stored prediction it reads stays English; confidence and model version are as stored."""
    confidence = float(prediction["confidence_score"])
    if knowledge is not None:
        localized = _localized_knowledge(knowledge, language)
        crop, disease = localized["crop"], localized["disease"]
        label = knowledge["class_label"]
        is_healthy = bool(knowledge["is_healthy"])
        symptoms = list(localized.get("symptoms") or [])
        treatment = list(localized.get("treatment") or [])
        precautions = list(localized.get("precautions") or [])
        advisory = localized["advisory"]
        review_status = localized["review_status"]
        predicted = _label(crop, disease)
    else:
        predicted = prediction["predicted_disease"]
        label = class_label or predicted
        if class_label:
            crop, disease = _fallback_names(class_label)
        else:
            crop, _, disease = predicted.partition(" — ")
            disease = disease or predicted
        is_healthy = disease.strip().lower() == "healthy"
        symptoms, treatment, precautions = [], [], []
        advisory = prediction.get("description") or _FALLBACK_ADVISORY
        # The stored fallback is our own sentence and has an Urdu version; any other stored description is English
        # knowledge-base text kept as history and is shown as stored.
        if language == "ur" and advisory == _FALLBACK_ADVISORY:
            advisory = _FALLBACK_ADVISORY_UR
        review_status = "pending_review"
    base, note = (_DISCLAIMER_UR, _UNREVIEWED_NOTE_UR) if language == "ur" else (_DISCLAIMER, _UNREVIEWED_NOTE)
    disclaimer = base if review_status == "reviewed" else base + note
    return {
        "predicted_disease": predicted,
        "class_label": label,
        "crop": crop,
        "disease": disease,
        "confidence_score": confidence,
        "confidence_band": "confident" if confidence >= LOW_CONFIDENCE_THRESHOLD else "low",
        "is_healthy": is_healthy,
        "symptoms": symptoms,
        "treatment": treatment,
        "precautions": precautions,
        "advisory": advisory,
        "review_status": review_status,
        "disclaimer": disclaimer,
        "model_version": prediction.get("model_version"),
        "created_at": prediction["created_at"],
    }


# Returns the case only if the caller owns it; otherwise a 404.
def _assert_owner(user: AuthenticatedUser, case: dict | None) -> dict:
    # 404 (not 403) whether the case doesn't exist or just isn't the caller's — doesn't confirm
    # or deny that a guessed id belongs to someone else (rule: 404 = not found / intentionally hidden).
    # Owner only: D11 makes prediction a farmer action, so an admin reads a case but never runs the model on it.
    if case is None or case["user_id"] != user.id:
        raise HTTPException(status_code=404, detail="Disease case not found")
    return case


# Creates a case for a photo in the caller's own storage folder and returns it with a signed link.
async def create_case(user: AuthenticatedUser, crop_id: str | None, storage_path: str) -> dict:
    # Server-side ownership check beyond the schema's regex (Field pattern in ai/schemas.py
    # can validate shape, not identity): the folder segment must be the caller's own id, so one
    # user can never create a case pointing at another user's uploaded object.
    if not storage_path.startswith(f"{user.id}/"):
        raise HTTPException(status_code=422, detail="storage_path must be under your own user id.")
    case = await disease_repository.create_case(user.id, crop_id, storage_path)
    return await _with_signed_url(case)


def _is_missing_object(exc: StorageApiError) -> bool:
    """True when storage says the object is not there.

    Supabase Storage answers a missing object with `{"statusCode": "404", "error": "not_found"}` (older servers used
    the S3 code `NoSuchKey`); any other storage error is a real fault and must still surface."""
    return str(exc.status) == "404" or str(exc.code).lower() in {"not_found", "nosuchkey"}


async def _with_signed_url(case: dict) -> dict:
    """Replaces the stored storage_path with a freshly minted signed URL before the response
    ever leaves the service layer — the disease-images bucket is private (security fix C2), so a
    raw path is never returned to a client.

    A photo object that is gone from storage (removed by an operator, or a legacy row) gives
    `image_signed_url: None` and the case still loads: the report and the expert route matter more
    than the picture, and the app shows a placeholder instead (A6 verification)."""
    storage_path = case.pop("storage_path")
    try:
        signed_url = await disease_repository.create_signed_url(storage_path, expires_in=_SIGNED_URL_SECONDS)
    except StorageApiError as exc:
        if not _is_missing_object(exc):
            raise
        case["image_signed_url"] = None
        return case
    if signed_url is None:
        # Storage answered without a link, which it does not do for a missing object (that is the error above): a
        # server-side fault, not something the caller did, so a 500, not the generic 422 used for bad input.
        raise HTTPException(status_code=500, detail="Could not prepare the case image for display.")
    case["image_signed_url"] = signed_url
    return case


async def fetch_case_report(access_token: str, case_id: str, language: Language = "en") -> dict | None:
    """The case, a signed link to its photo, its latest prediction and the AI report, read as the caller.

    `language` is the report's language (D21, `build_report`); English for a caller that does not pass one.

    Public for the consultations module (the assigned expert reads the case a consultation is about); the result has
    the fields of schemas.DiseaseCaseWithPredictionResponse. Row-level security decides who sees the case: the owner,
    an admin, or the expert assigned through a live consultation (is_case_expert, 20261022080000). None when the case
    does not exist or the caller may not see it. The photo link is then signed with the service role, because the
    bucket's own policies admit only the uploader; the path signed is the one RLS just returned to this caller, never
    a client-supplied one."""
    case = await disease_repository.get_case_with_prediction_as_user(access_token, case_id)
    if case is None:
        return None
    predictions = sorted(case.get("prediction") or [], key=lambda p: p["created_at"], reverse=True)
    prediction = predictions[0] if predictions else None
    case["prediction"] = prediction
    case["report"] = None
    if prediction is not None:
        index = _index_knowledge(await disease_repository.list_knowledge_as_user(access_token))
        knowledge = index.get(_match_key(prediction["predicted_disease"]))
        case["report"] = build_report(prediction, knowledge, language=language)
    return await _with_signed_url(case)


# Gets a case and its report for the caller, or a 404.
async def get_case_for_user(user: AuthenticatedUser, disease_case_id: str, language: Language = "en") -> dict:
    case = await fetch_case_report(user.access_token, disease_case_id, language)
    if case is None:
        raise HTTPException(status_code=404, detail="Disease case not found")
    return case


# Lists the disease knowledge rows the caller may read, text in the request's language (D21; same shape).
async def list_knowledge(user: AuthenticatedUser, language: Language = "en") -> list[dict]:
    rows = await disease_repository.list_knowledge_as_user(user.access_token)
    return [_localized_knowledge(row, language) for row in rows]


async def _fail(case_id: str, reason: str, status_code: int, detail: str) -> HTTPException:
    """Records the failure on the case before the error goes back, so a case never stays `pending` after a run."""
    await disease_repository.set_case_status(case_id, "failed", reason)
    return HTTPException(status_code=status_code, detail=detail)


def _crop_mismatch_advisory(crop_name: str, knowledge: dict | None, language: Language) -> str:
    """The D16 sentence naming the crop the photo looks like, in the request's language. The Urdu name is the
    knowledge row's `crop_ur` for the predicted class (filled for every class in C1); without one, the English name."""
    if language == "ur":
        urdu_crop = knowledge.get("crop_ur") if knowledge is not None else None
        return _CROP_MISMATCH_ADVISORY_UR.format(crop=pick(crop_name, urdu_crop, language))
    return _CROP_MISMATCH_ADVISORY.format(crop=crop_name)


async def predict(
    user: AuthenticatedUser, disease_case_id: str, chosen_crop: str | None = None, language: Language = "en"
) -> dict:
    """Runs the model on the case photo. `chosen_crop` is a `supported_crops()` key the farmer picked; when the model
    reads the photo as a different crop the response says `crop_matches: false` and the report carries no treatment,
    because a report for the wrong crop would be a confident answer about the wrong plant (BR-13, D16).

    `language` is the report's language (D21); the stored prediction row is always written in English."""
    if chosen_crop is not None and chosen_crop not in {crop["key"] for crop in supported_crops()}:
        raise HTTPException(status_code=422, detail="chosen_crop is not a crop the AI advisory supports.")
    case = _assert_owner(user, await disease_repository.get_disease_case(disease_case_id))
    case_id = case["id"]

    try:
        image_bytes = await disease_repository.download_case_image(case["storage_path"])
    # StorageException: the storage API returned an error response (e.g. the object doesn't
    # exist). httpx.HTTPError: a network-level failure before storage3 could even respond (both
    # are the realistic failure modes of the underlying storage3 client — see file_api.py, which
    # only catches HTTPStatusError itself and re-raises as StorageException).
    except (StorageException, httpx.HTTPError) as exc:
        # Any storage failure (object missing, network, permissions) — one message for all of
        # them, so a response can't be used to tell "doesn't exist" from "exists but broken".
        # `from exc` keeps the real cause in server-side logs; the client only ever sees the
        # generic detail above.
        raise await _fail(case_id, _FAILURE_IMAGE, 422, _IMAGE_FETCH_ERROR) from exc

    if len(image_bytes) > _MAX_IMAGE_BYTES:
        raise await _fail(case_id, _FAILURE_IMAGE, 422, _IMAGE_FETCH_ERROR)

    try:
        # A CPU-bound forward pass: run in a worker thread so it cannot stall every other request on the
        # event loop (inference runs in a threadpool). torch releases the GIL while computing.
        class_label, confidence = await asyncio.to_thread(get_classifier().predict, image_bytes)
    except ModelUnavailableError as exc:
        raise await _fail(case_id, _FAILURE_MODEL_UNAVAILABLE, 503, _MODEL_UNAVAILABLE_DETAIL) from exc
    except (UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise await _fail(case_id, _FAILURE_IMAGE, 422, _IMAGE_FETCH_ERROR) from exc

    # The raw label is the knowledge table's key, so the lookup needs no mapping (SRDS §34-§35).
    knowledge = await disease_repository.get_knowledge(class_label)
    if knowledge is not None:
        predicted_disease = _label(knowledge["crop"], knowledge["disease"])
        description: str = knowledge["advisory"]
        recommended_actions: list[str] = list(knowledge.get("treatment") or [])
    else:
        predicted_disease = _label(*_fallback_names(class_label))
        description, recommended_actions = _FALLBACK_ADVISORY, []

    predicted_crop = _crop_of_class(class_label)
    crop_matches = None if chosen_crop is None else predicted_crop["key"] == chosen_crop

    # The prediction row keeps the text shown at the time, as history; a later report reads the live knowledge row.
    prediction = await disease_repository.insert_prediction(
        disease_case_id=case_id,
        predicted_disease=predicted_disease,
        confidence_score=confidence,
        description=description,
        recommended_actions=recommended_actions,
        model_version=settings.model_version,
    )
    await disease_repository.set_case_status(case_id, "predicted", None)
    prediction["report"] = build_report(prediction, knowledge, class_label, language)
    # The stored row keeps the model's full output so an expert can read it as the AI's suggestion; the farmer's
    # response drops the treatment when the photo is of another crop and sends them to an expert instead (D16).
    response = {**prediction, "predicted_crop": predicted_crop, "crop_matches": crop_matches}
    if crop_matches is False:
        response.update(description=None, recommended_actions=[])
        response["report"] = {
            **response["report"],
            "symptoms": [],
            "treatment": [],
            "precautions": [],
            "advisory": _crop_mismatch_advisory(predicted_crop["name"], knowledge, language),
        }
    return response
