"""Marketplace database access: listings, categories, crops and listing views."""

import asyncio
import logging
from dataclasses import dataclass
from typing import Any

import httpx
from postgrest import APIError
from postgrest.types import CountMethod, ReturnMethod

from app.common.pagination import page_range
from app.common.rows import as_rows, first_row
from app.database.supabase_client import get_public_client, get_user_scoped_client

# owner reads profiles_public (20260923080100_profiles_public_view.sql), not profiles directly —
# profiles' own RLS only lets a caller see their own row, so a buyer browsing listings could never
# see any seller's name otherwise (confirmed live: this returned "owner": null for every listing).
# The category's `name_ur` comes beside `name` so the service can answer in the request's language (D21).
LISTING_SELECT = (
    "*, category:categories(id,name,name_ur,slug), owner:profiles_public(id,full_name,avatar_url,delivery_charge)"
)
PAGE_SIZE = 20

logger = logging.getLogger(__name__)

# What the availability read can actually fail with (D7): the database refusing or timing out the call (a statement
# timeout, a broken join in the IMS tables) arrives as a PostgREST APIError; a dropped connection or a client timeout as
# an httpx.HTTPError; our own deadline below as a TimeoutError; an unreadable body or a malformed row as a ValueError
# (JSON and pydantic validation), KeyError or TypeError.
AVAILABILITY_FAULTS = (APIError, httpx.HTTPError, TimeoutError, KeyError, TypeError, ValueError)
# A locked or slow IMS table would otherwise hold the page for the role's statement timeout (8 s signed in): past this,
# the listing says `unknown` and the page answers (contract "Listing availability": a timeout shows unknown).
AVAILABILITY_TIMEOUT_SECONDS = 2.0


# Each sort ends on created_at and id, so paging never repeats or skips a row among equals.
_SORTS: dict[str, list[tuple[str, bool]]] = {
    "newest": [("created_at", True)],
    "price_asc": [("price", False)],
    "price_desc": [("price", True)],
    "rating": [("rating_avg", True), ("rating_count", True)],
}


@dataclass(frozen=True)
class ListingFilters:
    category_id: str | None = None
    search: str | None = None
    min_price: float | None = None
    max_price: float | None = None
    seller_role: str | None = None
    city: str | None = None
    crop_name: str | None = None
    owner_id: str | None = None

    # Adds these filters to a listings query.
    def apply(self, query: Any) -> Any:
        if self.category_id:
            query = query.eq("category_id", self.category_id)
        if self.owner_id:
            query = query.eq("owner_id", self.owner_id)
        if self.search:
            query = query.ilike("title", f"%{self.search}%")
        if self.min_price is not None:
            query = query.gte("price", self.min_price)
        if self.max_price is not None:
            query = query.lte("price", self.max_price)
        if self.seller_role:
            query = query.eq("seller_role", self.seller_role)
        if self.city:
            query = query.ilike("location->>city", f"%{self.city}%")
        if self.crop_name:
            query = query.contains("crop_compatibility", [self.crop_name])
        return query


# Reads the listings that match the browse filters (category, search, price and more).
async def fetch_listings(
    filters: ListingFilters,
    sort: str = "newest",
    page: int = 0,
    access_token: str | None = None,
    limit: int | None = None,
) -> list[dict]:
    # With the caller's token the policies add their own listings in every status (listings_select_active_or_owner);
    # without it, anon sees active listings only.
    client = await get_user_scoped_client(access_token) if access_token else get_public_client()
    query = filters.apply(client.table("listings").select(LISTING_SELECT))
    for column, descending in _SORTS[sort]:
        # Unrated listings come after every rated one, not before.
        query = query.order(column, desc=descending, nullsfirst=False)
    query = query.order("created_at", desc=True).order("id")

    offset, end = page_range()
    if page:  # legacy `page` parameter (fixed 20 per page); limit/offset are the supported way now
        offset, end = page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1
    if limit:  # a home row: its own short length, whatever the request's page says
        offset, end = 0, limit - 1
    query = query.range(offset, end)
    response = await query.execute()
    return as_rows(response)


# Counts what the public market would show for these filters.
async def count_listings(filters: ListingFilters) -> int:
    query = get_public_client().table("listings").select("id", count=CountMethod.exact).eq("status", "active")
    response = await filters.apply(query).limit(1).execute()
    return response.count or 0


# The newest listings for sale sharing one column value, leaving one listing out.
async def fetch_listings_sharing(column: str, value: str, excluding: str, limit: int) -> list[dict]:
    response = await (
        get_public_client()
        .table("listings")
        .select(LISTING_SELECT)
        .eq("status", "active")
        .eq(column, value)
        .neq("id", excluding)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    return as_rows(response)


# The ids of the listings looked at most over the last 30 days, most first. The function returns no viewer and no count.
async def fetch_popular_ids(limit: int) -> list[str]:
    response = await get_public_client().rpc("popular_listing_ids", {"p_limit": limit}).execute()
    ids = response.data
    return [str(value) for value in ids] if isinstance(ids, list) else []


# The listings for sale among these ids, in no particular order.
async def fetch_listings_by_ids(ids: list[str]) -> list[dict]:
    if not ids:
        return []
    response = await (
        get_public_client().table("listings").select(LISTING_SELECT).eq("status", "active").in_("id", ids).execute()
    )
    return as_rows(response)


# The home banners that are on, in the admin's order.
async def fetch_banners() -> list[dict]:
    response = await (
        get_public_client()
        .table("banners")
        .select("*")
        .eq("is_active", True)
        .order("sort_order")
        .order("created_at")
        .limit(10)
        .execute()
    )
    return as_rows(response)


# Every banner, the ones that are off too (admin).
async def fetch_banners_for_admin(access_token: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await client.table("banners").select("*").order("sort_order").order("created_at").execute()
    return as_rows(response)


# Inserts a banner (admin).
async def create_banner(access_token: str, fields: dict[str, Any]) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table("banners").insert(fields).execute()
    return first_row(response)


# Updates a banner (admin).
async def update_banner(access_token: str, banner_id: str, fields: dict[str, Any]) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table("banners").update(fields).eq("id", banner_id).execute()
    return first_row(response)


# Deletes a banner (admin).
async def delete_banner(access_token: str, banner_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table("banners").delete().eq("id", banner_id).execute()


# A seller's public facts, or None for someone who does not sell.
async def fetch_seller_summary(seller_id: str) -> dict | None:
    response = await get_public_client().rpc("seller_summary", {"p_seller": seller_id}).execute()
    return next(iter(as_rows(response)), None)


# The caller's saved listings that are still visible to them, newest first.
async def fetch_wishlist(access_token: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("wishlist_items")
        .select(f"listing:listings!inner({LISTING_SELECT})")
        .order("added_at", desc=True)
        .range(*page_range())
        .execute()
    )
    return [row["listing"] for row in as_rows(response)]


# Saves listings to the caller's wishlist; one already saved is left as it is.
async def add_to_wishlist(access_token: str, user_id: str, listing_ids: list[str]) -> None:
    client = await get_user_scoped_client(access_token)
    await (
        client.table("wishlist_items")
        .upsert(
            [{"user_id": user_id, "listing_id": listing_id} for listing_id in listing_ids],
            on_conflict="user_id,listing_id",
            ignore_duplicates=True,
            returning=ReturnMethod.minimal,
        )
        .execute()
    )


# Removes one listing from the caller's wishlist.
async def remove_from_wishlist(access_token: str, user_id: str, listing_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table("wishlist_items").delete().eq("user_id", user_id).eq("listing_id", listing_id).execute()


# Which of these listings are still for sale.
async def fetch_active_ids(listing_ids: list[str]) -> list[str]:
    if not listing_ids:
        return []
    response = await (
        get_public_client().table("listings").select("id").eq("status", "active").in_("id", listing_ids).execute()
    )
    return [row["id"] for row in as_rows(response)]


async def fetch_availability(listing_ids: list[str], access_token: str | None = None) -> dict[str, str]:
    """One `listing_availability` call for a page of listings (20261019080000_order_dispatch.sql). With the caller's
    token it also answers for their own hidden or sold listings, as the listing read does."""
    if not listing_ids:
        return {}
    try:
        client = await get_user_scoped_client(access_token) if access_token else get_public_client()
        response = await asyncio.wait_for(
            client.rpc("listing_availability", {"listing_ids": listing_ids}).execute(), AVAILABILITY_TIMEOUT_SECONDS
        )
        words = {row["listing_id"]: row["availability"] for row in as_rows(response)}
    except AVAILABILITY_FAULTS:
        # Since B3 the answer comes from the IMS stock tables, and an IMS problem never breaks browsing (SRDS §53.39,
        # D7): each listing then says `unknown` instead of the page failing. A programming error still raises.
        logger.warning("listing availability unavailable; showing unknown", exc_info=True)
        return dict.fromkeys(listing_ids, "unknown")
    # A listing the function did not answer for (hidden from this caller) is `unknown` too, never missing.
    return {listing_id: words.get(listing_id, "unknown") for listing_id in listing_ids}


# Reads one listing with its relations, or None.
async def fetch_listing_by_id(listing_id: str, access_token: str | None = None) -> dict | None:
    client = await get_user_scoped_client(access_token) if access_token else get_public_client()
    response = await client.table("listings").select(LISTING_SELECT).eq("id", listing_id).limit(1).execute()
    rows = as_rows(response)
    return rows[0] if rows else None


# PostgREST answers at most this many rows per request, so the cities are read in pages of it.
FILTER_OPTIONS_CHUNK = 1000


async def fetch_filter_option_rows() -> tuple[list[dict], dict | None, dict | None]:
    """The rows the market's filter options come from (D20): every listing for sale's location, and its cheapest and
    dearest listing. Read as anon, so only active listings count, the same ones anyone browsing sees; the explicit
    status filter keeps it so if the policy ever widens."""
    client = get_public_client()
    locations: list[dict] = []
    offset = 0
    while True:
        response = await (
            client.table("listings")
            .select("location")
            .eq("status", "active")
            .order("id")
            .range(offset, offset + FILTER_OPTIONS_CHUNK - 1)
            .execute()
        )
        rows = as_rows(response)
        locations.extend(rows)
        if len(rows) < FILTER_OPTIONS_CHUNK:
            break
        offset += FILTER_OPTIONS_CHUNK
    lowest, highest = await asyncio.gather(
        client.table("listings").select("price").eq("status", "active").order("price").limit(1).execute(),
        client.table("listings").select("price").eq("status", "active").order("price", desc=True).limit(1).execute(),
    )
    # An empty market has no cheapest listing: None, never the 404 first_row raises.
    return locations, next(iter(as_rows(lowest)), None), next(iter(as_rows(highest)), None)


# Reads all categories, sorted by their English name: the order and the pages stay the same in both languages. `*`
# brings `name_ur` beside `name`; the service picks one (D21).
async def fetch_categories() -> list[dict]:
    response = await get_public_client().table("categories").select("*").order("name").range(*page_range()).execute()
    return as_rows(response)


# Inserts a category (admin).
async def create_category(access_token: str, fields: dict[str, Any]) -> dict:
    # N1 fix: insert() has no .select() on the pinned postgrest-py client — the write's own
    # returning=representation default already includes the full row.
    client = await get_user_scoped_client(access_token)
    response = await client.table("categories").insert(fields).execute()
    return first_row(response)


# Updates a category (admin).
async def update_category(access_token: str, category_id: str, fields: dict[str, Any]) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table("categories").update(fields).eq("id", category_id).execute()
    return first_row(response)


# Deletes a category (admin).
async def delete_category(access_token: str, category_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table("categories").delete().eq("id", category_id).execute()


# Reads all crops, sorted by name.
async def fetch_crops() -> list[dict]:
    response = await get_public_client().table("crops").select("*").order("name").range(*page_range()).execute()
    return as_rows(response)


# Inserts a listing for its owner.
async def create_listing(access_token: str, owner_id: str, fields: dict[str, Any]) -> dict:
    # N1 fix — see create_category's comment above.
    client = await get_user_scoped_client(access_token)
    response = await client.table("listings").insert({"owner_id": owner_id, **fields}).execute()
    return first_row(response)


# Edit and delete match the owner as well as the id: only the owner changes or removes a listing (BR-15). An admin
# moderates through update_listing_status instead, which is audited; anyone else matches no row and gets a 404.
async def update_listing(access_token: str, listing_id: str, owner_id: str, fields: dict[str, Any]) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table("listings").update(fields).eq("id", listing_id).eq("owner_id", owner_id).execute()
    return first_row(response)


# Deletes the owner's own listing.
async def delete_listing(access_token: str, listing_id: str, owner_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    response = await client.table("listings").delete().eq("id", listing_id).eq("owner_id", owner_id).execute()
    first_row(response)


# Changes a listing's status (moderation).
async def update_listing_status(access_token: str, listing_id: str, status: str) -> None:
    # first_row: a listing that does not exist (or that the policies refuse) is a 404, so no audit row is written for
    # a change that did not happen.
    client = await get_user_scoped_client(access_token)
    response = await client.table("listings").update({"status": status}).eq("id", listing_id).execute()
    first_row(response)


# Reads all listings for the admin moderation screen.
async def fetch_all_listings_for_moderation(access_token: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("listings")
        .select(LISTING_SELECT)
        .order("created_at", desc=True)
        .range(*page_range())
        .execute()
    )
    return as_rows(response)


# Records that a user viewed a listing.
async def record_listing_view(access_token: str, listing_id: str, viewer_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    try:
        # returning=minimal: a viewer may insert a view row but cannot select it back (the select policy is for the
        # listing owner and admins), and the default "return the row" made every non-owner view fail with a 500.
        await (
            client.table("listing_views")
            .insert({"listing_id": listing_id, "viewer_id": viewer_id}, returning=ReturnMethod.minimal)
            .execute()
        )
    except APIError as exc:
        if exc.code != "42501":
            raise
        # Row-level security refuses a view of your own listing on purpose (an owner's own visits are not counted).


# Counts the views of each given listing.
async def fetch_listing_view_counts(access_token: str, listing_ids: list[str]) -> dict[str, int]:
    if not listing_ids:
        return {}
    client = await get_user_scoped_client(access_token)
    response = await client.table("listing_views").select("listing_id").in_("listing_id", listing_ids).execute()
    rows = as_rows(response)
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["listing_id"]] = counts.get(row["listing_id"], 0) + 1
    return counts
