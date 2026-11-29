"""Reference data database access: currencies and units, read and admin edit."""

from typing import Any, Literal

from app.common.pagination import page_range
from app.common.rows import as_rows, first_row
from app.database.supabase_client import get_public_client, get_user_scoped_client

RefDataTable = Literal["currencies", "units"]


# Reads all currencies.
async def fetch_currencies() -> list[dict]:
    response = await get_public_client().table("currencies").select("*").order("code").range(*page_range()).execute()
    return as_rows(response)


# Reads all measurement units. `*` brings `label_ur` beside `label`; the service picks one (D21).
async def fetch_units() -> list[dict]:
    response = await get_public_client().table("units").select("*").order("label").range(*page_range()).execute()
    return as_rows(response)


# Reads every row of one reference table.
async def fetch_rows(table: RefDataTable) -> list[dict]:
    response = await get_public_client().table(table).select("*").range(*page_range()).execute()
    return as_rows(response)


# Inserts a row into a reference table and returns it.
async def create_row(access_token: str, table: RefDataTable, row: dict[str, Any]) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table(table).insert(row).execute()
    return first_row(response)


# Updates a row in a reference table.
async def update_row(access_token: str, table: RefDataTable, row_id: str, patch: dict[str, Any]) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table(table).update(patch).eq("id", row_id).execute()


# Deletes a row from a reference table.
async def delete_row(access_token: str, table: RefDataTable, row_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table(table).delete().eq("id", row_id).execute()
