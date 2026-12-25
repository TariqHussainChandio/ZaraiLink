"""C2 (D21): the request language from `Accept-Language`, and the English fallback of `pick`/`pick_list`.

The dependency is exercised through a real FastAPI app and TestClient, so the header reaches it the way it does in
production; the OpenAPI check proves the dependency adds no parameter to the contract (the generated client must not
change because a route starts answering in Urdu).
"""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.common.language import (
    Language,
    get_language,
    language_from_header,
    pick,
    pick_list,
    pick_optional,
)


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("ur", "ur"),
        ("UR", "ur"),
        ("ur-PK", "ur"),
        ("ur-pk", "ur"),
        (" ur ", "ur"),
        ("en", "en"),
        ("en-US", "en"),
        (None, "en"),
        ("", "en"),
        ("   ", "en"),
        ("*", "en"),
        ("pa", "en"),
        ("urdu", "en"),
        ("ur_PK", "en"),
        (",,;;;q=", "en"),
        ("\x00garbage\x7f", "en"),
        ("ur;q=0.9, en;q=0.8", "ur"),
        ("en;q=0.8, ur;q=0.9", "ur"),
        ("en, ur;q=0.9", "en"),
        ("ur, en", "ur"),
        ("en, ur", "en"),
        ("ur;q=0, en", "en"),
        ("ur;q=0", "en"),
        ("ur;q=abc", "ur"),
        ("ur;q=2, en;q=0.5", "ur"),
        ("fr;q=1, ur;q=0.9", "en"),
        ("ur-PK;q=0.9, en-US;q=0.5", "ur"),
        ("ur" + ", en" * 1000, "ur"),
        ("en" * 200 + ", ur", "en"),
    ],
)
def test_language_from_header(header: str | None, expected: Language) -> None:
    assert language_from_header(header) == expected


def _app() -> FastAPI:
    app = FastAPI()

    @app.get("/probe")
    async def probe(language: Language = Depends(get_language)) -> dict[str, str]:
        return {"language": language}

    return app


@pytest.mark.parametrize(
    ("headers", "expected"),
    [
        ({"Accept-Language": "ur"}, "ur"),
        ({"Accept-Language": "ur-PK"}, "ur"),
        ({"Accept-Language": "en"}, "en"),
        ({"Accept-Language": "garbage;;"}, "en"),
        ({}, "en"),
    ],
)
def test_get_language_dependency_reads_the_request_header(headers: dict[str, str], expected: str) -> None:
    client = TestClient(_app())
    response = client.get("/probe", headers=headers)
    assert response.status_code == 200
    assert response.json() == {"language": expected}


def test_get_language_adds_no_parameter_to_the_openapi_document() -> None:
    schema = _app().openapi()
    assert "parameters" not in schema["paths"]["/probe"]["get"]


def test_pick_returns_urdu_only_when_the_request_is_urdu_and_the_urdu_text_exists() -> None:
    assert pick("Wheat", "گندم", "ur") == "گندم"
    assert pick("Wheat", "گندم", "en") == "Wheat"
    assert pick("Wheat", None, "ur") == "Wheat"
    assert pick("Wheat", "", "ur") == "Wheat"
    assert pick("Wheat", "  \n", "ur") == "Wheat"


def test_pick_optional_keeps_a_null_english_value() -> None:
    assert pick_optional(None, "تفصیل", "ur") == "تفصیل"
    assert pick_optional(None, "تفصیل", "en") is None
    assert pick_optional(None, None, "ur") is None
    assert pick_optional("Details", " ", "ur") == "Details"


def test_pick_list_uses_the_urdu_list_only_when_it_has_text() -> None:
    english = ["Yellow leaves", "Brown spots"]
    urdu = ["پیلے پتے", "بھورے دھبے"]
    assert pick_list(english, urdu, "ur") == urdu
    assert pick_list(english, urdu, "en") == english
    assert pick_list(english, None, "ur") == english
    assert pick_list(english, [], "ur") == english
    assert pick_list(english, ["", "  "], "ur") == english
