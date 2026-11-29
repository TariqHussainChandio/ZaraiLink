"""The request language (D21, Plan C phase C2).

The app sends `Accept-Language: en` or `ur` on every call (`frontend/services/api/client.ts`). A route that returns
reference text (category, crop and unit names, required documents, disease advice) takes `get_language` as a
dependency and passes each English/Urdu column pair through `pick`; the response shape stays the same, only the text
changes (docs/plan-localization.md §3, "Server language").

`get_language` reads `request.headers` rather than declaring a `Header()` parameter on purpose: a declared header
would appear in the OpenAPI document as a parameter of every route that uses it and change the generated client,
while the language is a transport concern the client already sets once for every request.
"""

from typing import Literal, TypeGuard

from fastapi import Request

Language = Literal["en", "ur"]

# A header longer than this is not from our app; reading only its start keeps a hostile header cheap to parse.
_MAX_HEADER_LENGTH = 256


def _quality(params: list[str]) -> float:
    """The `q` weight of one language range (RFC 9110 §12.4.2); a missing or malformed weight counts as 1."""
    for param in params:
        name, _, value = param.partition("=")
        if name.strip().lower() == "q":
            try:
                weight = float(value.strip())
            except ValueError:
                return 1.0
            return weight if 0.0 <= weight <= 1.0 else 1.0
    return 1.0


def language_from_header(header: str | None) -> Language:
    """'ur' when the most preferred language range has the primary subtag `ur` (`ur`, `ur-PK`), else 'en'.

    The most preferred range is the one with the highest `q`, the first listed on a tie. English is the default for a
    missing, empty or unreadable header, and for any other language, because English is the text every row has (D21:
    Urdu falls back to English, never the other way round). A range with `q=0` means "not acceptable" and is skipped.
    """
    if not header:
        return "en"
    best_tag = ""
    best_weight = 0.0
    for entry in header[:_MAX_HEADER_LENGTH].split(","):
        tag, *params = entry.split(";")
        tag = tag.strip().lower()
        if not tag:
            continue
        weight = _quality(params)
        if weight > best_weight:
            best_tag, best_weight = tag, weight
    return "ur" if best_tag.split("-", 1)[0] == "ur" else "en"


def get_language(request: Request) -> Language:
    """FastAPI dependency: the language to answer in, from the request's `Accept-Language` (D21)."""
    return language_from_header(request.headers.get("accept-language"))


# A TypeGuard so the caller sees `urdu` as `str` on the Urdu branch.
def _use_urdu(urdu: str | None, language: Language) -> TypeGuard[str]:
    return language == "ur" and urdu is not None and bool(urdu.strip())


def pick(english: str, urdu: str | None, language: Language) -> str:
    """The Urdu text when the request is in Urdu and the Urdu column holds text, otherwise the English (D21).

    A null or blank Urdu value falls back to English, so a screen never shows an empty label
    (docs/plan-localization.md §4, "Fallback")."""
    if _use_urdu(urdu, language):
        return urdu
    return english


def pick_optional(english: str | None, urdu: str | None, language: Language) -> str | None:
    """`pick` for a column that may itself be null in English (a description, an optional label)."""
    if _use_urdu(urdu, language):
        return urdu
    return english


def pick_list(english: list[str], urdu: list[str] | None, language: Language) -> list[str]:
    """`pick` for a `text[]` column (disease symptoms, treatments): the Urdu list when the request is in Urdu and it
    has at least one non-blank item, otherwise the English list. Lists are never mixed item by item, because the
    two lists are written and reviewed separately and need not line up (D21, `review_status_ur`)."""
    if language == "ur" and urdu and any(item.strip() for item in urdu):
        return urdu
    return english
