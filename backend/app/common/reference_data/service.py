"""Reference data business logic: reads, and admin edits done as the admin."""

from typing import Any

from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError

from app.auth.dependencies import AuthenticatedUser
from app.common.language import Language, pick
from app.common.reference_data import repository as repo
from app.common.reference_data.repository import RefDataTable
from app.common.reference_data.schemas import UrduName


# Returns all currencies, each name in the request's language (D21 follow-up): the Urdu name replaces the English in
# the same field when there is one, as for units.
async def fetch_currencies(language: Language = "en") -> list[dict]:
    currencies = await repo.fetch_currencies()
    return [{**currency, "name": pick(currency["name"], currency.get("name_ur"), language)} for currency in currencies]


# Returns all measurement units, each label in the request's language (D21): the Urdu label replaces the English in
# the same field when there is one, so the response shape is the same in both languages.
async def fetch_units(language: Language = "en") -> list[dict]:
    units = await repo.fetch_units()
    return [{**unit, "label": pick(unit["label"], unit.get("label_ur"), language)} for unit in units]


# Returns every row of one reference table, raw: a unit keeps `label` and `label_ur` apart, whatever the request's
# language, because the admin editor fills both fields from this read (D21 amendment).
async def fetch_rows(table: RefDataTable) -> list[dict]:
    return await repo.fetch_rows(table)


# The Urdu column of each bilingual reference table (D21): the admin enters it beside the English one.
_URDU_COLUMN: dict[RefDataTable, str] = {"units": "label_ur", "currencies": "name_ur"}


# Checks the table's Urdu column when the body has one (see `UrduName`): a blank one becomes null, an over-long or
# non-text one is a 422 like any request validation error. Other fields are left to the table's own constraints.
def _checked(table: RefDataTable, row: dict[str, Any]) -> dict[str, Any]:
    column = _URDU_COLUMN[table]
    if column not in row:
        return row
    try:
        name = UrduName.model_validate({"value": row[column]})
    except ValidationError as exc:
        raise RequestValidationError(
            [{**error, "loc": ("body", column)} for error in exc.errors(include_url=False)]
        ) from exc
    return {**row, column: name.value}


# Adds a row as the admin.
async def create_row(user: AuthenticatedUser, table: RefDataTable, row: dict[str, Any]) -> dict:
    created = await repo.create_row(user.access_token, table, _checked(table, row))
    # The audit row is written atomically by the database (20261023080000).
    return created


# Updates a row as the admin.
async def update_row(user: AuthenticatedUser, table: RefDataTable, row_id: str, patch: dict[str, Any]) -> None:
    await repo.update_row(user.access_token, table, row_id, _checked(table, patch))
    # The audit row is written atomically by the database (20261023080000).


# Deletes a row as the admin.
async def delete_row(user: AuthenticatedUser, table: RefDataTable, row_id: str) -> None:
    await repo.delete_row(user.access_token, table, row_id)
    # The audit row is written atomically by the database (20261023080000).
