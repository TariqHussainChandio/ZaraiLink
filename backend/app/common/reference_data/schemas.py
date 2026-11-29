"""Response models for currencies and measurement units, and the admin's Urdu names for both."""

from pydantic import BaseModel, Field, field_validator


# A currency: code, symbol and name. The public read answers `name` in the request's language, so it carries no
# `name_ur` (D21: one shape in both languages). The symbol stays "Rs." in both (plan-localization §4).
class Currency(BaseModel):
    id: str
    code: str
    symbol: str
    name: str


# A currency as the admin editor reads it: raw, the English `name` and the Urdu `name_ur` side by side, so an edit form
# filled from it saves each language into its own column (D21 follow-up, 2026-11-29).
class CurrencyRow(Currency):
    name_ur: str | None = None


# A measurement unit: code, label and what it applies to. The public read answers `label` in the request's language,
# so it carries no `label_ur` (D21: one shape in both languages).
class Unit(BaseModel):
    id: str
    code: str
    label: str
    applies_to: str | None = None


# A unit as the admin editor reads it: raw, with the English `label` and the Urdu `label_ur` side by side, never
# translated, so an edit form filled from it saves each language into its own column (D21 amendment, 2026-11-28).
class UnitRow(Unit):
    label_ur: str | None = None


# The Urdu text of one reference row in an admin create or update: a unit's `label_ur` or a currency's `name_ur`.
# Trimmed; a blank one clears it (null), so the row falls back to its English text; otherwise 1 to 120 characters, the
# `units_label_ur_check` of 20261126080000 and the `currencies_name_ur_check` of 20261129100000.
class UrduName(BaseModel):
    value: str | None = Field(default=None, max_length=120)

    @field_validator("value", mode="before")
    @classmethod
    def _blank_is_none(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or None
        return value
