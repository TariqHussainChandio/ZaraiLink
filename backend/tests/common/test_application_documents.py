"""The shared application-document helper answers the required document's label in the request language (D21)."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.common import application_documents
from app.common.application_documents import DOCUMENT_COLUMNS, localize_document
from app.common.schemas import ApplicationDocument


def _row(label_ur: str | None) -> dict:
    return {
        "id": "doc-1",
        "required_document_id": "req-1",
        "file_name": "cnic.pdf",
        "mime_type": "application/pdf",
        "size_bytes": 1024,
        "created_at": "2026-11-28T00:00:00Z",
        "required_document": {"id": "req-1", "code": "cnic", "label": "CNIC copy", "label_ur": label_ur},
    }


def test_the_embed_reads_the_urdu_label():
    assert "required_documents(id,code,label,label_ur)" in DOCUMENT_COLUMNS


def test_an_urdu_request_gets_the_urdu_label_in_the_same_field():
    localized = localize_document(_row("شناختی کارڈ کی نقل"), "ur")
    assert localized["required_document"] == {"id": "req-1", "code": "cnic", "label": "شناختی کارڈ کی نقل"}


def test_an_english_request_keeps_the_english_label():
    localized = localize_document(_row("شناختی کارڈ کی نقل"), "en")
    assert localized["required_document"]["label"] == "CNIC copy"
    assert "label_ur" not in localized["required_document"]


@pytest.mark.parametrize("missing", [None, "", "   "])
def test_a_missing_or_blank_urdu_label_falls_back_to_english(missing):
    assert localize_document(_row(missing), "ur")["required_document"]["label"] == "CNIC copy"


def test_a_document_without_a_required_document_is_returned_unchanged():
    row = {**_row(None), "required_document_id": None, "required_document": None}
    assert localize_document(row, "ur") == row


def test_the_localized_row_still_matches_the_response_model():
    # The response keeps the shape of ApplicationDocument: only the text of `label` changes.
    document = ApplicationDocument.model_validate(localize_document(_row("شناختی کارڈ کی نقل"), "ur"))
    assert document.required_document is not None
    assert document.required_document.label == "شناختی کارڈ کی نقل"


def _client_returning(rows: list[dict]) -> MagicMock:
    query = MagicMock()
    query.select.return_value = query
    query.eq.return_value = query
    query.order.return_value = query
    query.limit.return_value = query
    query.execute = AsyncMock(return_value=SimpleNamespace(data=rows))
    client = MagicMock()
    client.table.return_value = query
    return client


@pytest.mark.asyncio
@pytest.mark.parametrize(("language", "expected"), [("ur", "شناختی کارڈ کی نقل"), ("en", "CNIC copy")])
async def test_list_documents_labels_each_row_in_the_request_language(language, expected):
    client = _client_returning([_row("شناختی کارڈ کی نقل")])
    with patch.object(application_documents, "get_user_scoped_client", AsyncMock(return_value=client)):
        rows = await application_documents.list_documents("tok", application_documents.DEALER, "dealer-1", language)
    client.table.assert_called_once_with("dealer_documents")
    client.table.return_value.select.assert_called_once_with(DOCUMENT_COLUMNS)
    assert [row["required_document"]["label"] for row in rows] == [expected]


@pytest.mark.asyncio
async def test_list_documents_defaults_to_english():
    client = _client_returning([_row("شناختی کارڈ کی نقل")])
    with patch.object(application_documents, "get_user_scoped_client", AsyncMock(return_value=client)):
        rows = await application_documents.list_documents("tok", application_documents.EXPERT, "expert-1")
    assert rows[0]["required_document"]["label"] == "CNIC copy"


@pytest.mark.asyncio
async def test_register_answers_in_the_request_language():
    client = _client_returning([_row("شناختی کارڈ کی نقل")])
    client.table.return_value.insert.return_value = client.table.return_value
    with patch.object(application_documents, "get_user_scoped_client", AsyncMock(return_value=client)):
        row = await application_documents.register(
            "tok", application_documents.EXPERT, "expert-1", "expert-1/cnic.pdf", "cnic.pdf", "req-1", "ur"
        )
    assert row["required_document"]["label"] == "شناختی کارڈ کی نقل"
