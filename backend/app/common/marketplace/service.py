"""Marketplace service: listing and category rules on top of the repository."""

import asyncio

from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser
from app.common.errors import AppHTTPException
from app.common.language import Language, pick
from app.common.marketplace import repository as repo

FOREIGN_PRODUCT = "You can link only your own inventory product"


def _for_viewer(listings: list[dict], user: AuthenticatedUser | None) -> list[dict]:
    """Which IMS product a listing sells from is the dealer's private inventory (SRDS §15): only the listing's owner
    gets `inventory_product_id` (My Listings and Edit Listing need it); everyone else, signed out, a buyer, another
    dealer or the admin, gets null."""
    for listing in listings:
        if user is None or listing.get("owner_id") != user.id:
            listing["inventory_product_id"] = None
    return listings


async def _with_availability(listings: list[dict], access_token: str | None = None) -> list[dict]:
    """Adds each listing's stock word. Browsing never fails because of it: the repository answers `unknown` when the
    answer cannot be had (the availability contract, D7: stock problems never block the marketplace)."""
    words = await repo.fetch_availability([listing["id"] for listing in listings], access_token)
    for listing in listings:
        listing["availability"] = words.get(listing["id"], "unknown")
    return listings


def _foreign_product(exc: APIError, fields: dict) -> bool:
    """True when the write was refused because the linked IMS product is not the caller's. The trigger
    guard_inventory_references (20261021080000_inventory_data_model.sql) raises 42501 for it; row-level security
    raises the same code for a seller the policies refuse, so the message tells the two apart and that refusal
    passes through unchanged."""
    return (
        exc.code == "42501"
        and fields.get("inventory_product_id") is not None
        and "row-level security" not in (exc.message or "")
    )


# Builds the location object, or None when no part of it is given.
def _location(country: str | None, province: str | None, city: str | None) -> dict | None:
    if not country and not province and not city:
        return None
    return {"country": country, "province": province, "city": city}


# Lists listings for browsing with the given filters.
async def fetch_listings(
    filters: repo.ListingFilters,
    sort: str = "newest",
    page: int = 0,
    user: AuthenticatedUser | None = None,
) -> list[dict]:
    # A seller's own list (My Listings) includes what is hidden or sold, so they can restock or reopen it; everyone
    # else, the seller browsing included, sees what is for sale.
    token = user.access_token if user is not None and filters.owner_id == user.id else None
    listings = await _with_availability(await repo.fetch_listings(filters, sort, page, token), token)
    return _for_viewer(listings, user)


# How many listings the market would show for these filters.
async def count_listings(filters: repo.ListingFilters) -> int:
    return await repo.count_listings(filters)


RELATED_LIMIT = 8
HOME_ROW = 10


async def fetch_related(listing_id: str, user: AuthenticatedUser | None = None) -> dict[str, list[dict]]:
    """More from the same seller, and others in the same category from other sellers: plain queries, no recommender."""
    listing = await fetch_listing_by_id(listing_id, user)
    same_seller = await repo.fetch_listings_sharing("owner_id", listing["owner_id"], listing_id, RELATED_LIMIT)
    similar: list[dict] = []
    if listing.get("category_id"):
        # Twice the number shown, so this seller's own can be left out and the row still fills.
        rows = await repo.fetch_listings_sharing("category_id", listing["category_id"], listing_id, RELATED_LIMIT * 2)
        similar = [row for row in rows if row["owner_id"] != listing["owner_id"]][:RELATED_LIMIT]
    await _with_availability(same_seller + similar)
    return {"same_seller": _for_viewer(same_seller, user), "similar": _for_viewer(similar, user)}


async def _nothing() -> list[dict]:
    return []


async def fetch_home_rows(city: str | None, user: AuthenticatedUser | None = None) -> dict[str, list[dict]]:
    """The home screen's rows, by plain queries: the newest, the most viewed over 30 days, and the newest in the given
    city."""
    newest, popular_ids, nearby = await asyncio.gather(
        repo.fetch_listings(repo.ListingFilters(), "newest", limit=HOME_ROW),
        repo.fetch_popular_ids(HOME_ROW),
        repo.fetch_listings(repo.ListingFilters(city=city), "newest", limit=HOME_ROW) if city else _nothing(),
    )
    # The database gives the order; the listings come back in any.
    rank = {listing_id: position for position, listing_id in enumerate(popular_ids)}
    popular = sorted(await repo.fetch_listings_by_ids(popular_ids), key=lambda row: rank[row["id"]])
    await _with_availability(newest + popular + nearby)
    return {
        "newest": _for_viewer(newest, user),
        "popular": _for_viewer(popular, user),
        "nearby": _for_viewer(nearby, user),
    }


# The home banners, each title in the request's language (D21).
async def fetch_banners(language: Language = "en") -> list[dict]:
    return [{**row, "title": pick(row["title"], row.get("title_ur"), language)} for row in await repo.fetch_banners()]


# Every banner as stored, for the admin's screen.
async def fetch_banners_for_admin(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_banners_for_admin(user.access_token)


# Creates a banner (admin); the database writes the audit row (BR-15).
async def create_banner(user: AuthenticatedUser, fields: dict) -> dict:
    return await repo.create_banner(user.access_token, fields)


# Updates a banner (admin).
async def update_banner(user: AuthenticatedUser, banner_id: str, fields: dict) -> dict:
    return await repo.update_banner(user.access_token, banner_id, fields)


# Deletes a banner (admin).
async def delete_banner(user: AuthenticatedUser, banner_id: str) -> None:
    await repo.delete_banner(user.access_token, banner_id)


# A seller's public facts, or 404 for someone who does not sell.
async def fetch_seller_summary(seller_id: str) -> dict:
    summary = await repo.fetch_seller_summary(seller_id)
    if summary is None:
        raise HTTPException(status_code=404, detail="Seller not found")
    return summary


# The buyer's saved listings.
async def fetch_wishlist(user: AuthenticatedUser) -> list[dict]:
    return _for_viewer(await _with_availability(await repo.fetch_wishlist(user.access_token)), user)


# Saves listings; the database lets only a buyer keep a wishlist (D20).
async def _save(user: AuthenticatedUser, listing_ids: list[str]) -> None:
    if not listing_ids:
        return
    try:
        await repo.add_to_wishlist(user.access_token, user.id, listing_ids)
    except APIError as exc:
        if exc.code == "42501":
            raise AppHTTPException(403, "This listing cannot be saved", "forbidden") from exc
        raise


async def add_to_wishlist(user: AuthenticatedUser, listing_id: str) -> None:
    await _save(user, [listing_id])


async def merge_wishlist(user: AuthenticatedUser, listing_ids: list[str]) -> None:
    """A phone's saved list joins the account once. A listing no longer for sale is left out, not an error."""
    await _save(user, await repo.fetch_active_ids(listing_ids))


async def remove_from_wishlist(user: AuthenticatedUser, listing_id: str) -> None:
    await repo.remove_from_wishlist(user.access_token, user.id, listing_id)


# Returns one listing, or 404 when it is not visible to this viewer.
async def fetch_listing_by_id(listing_id: str, user: AuthenticatedUser | None = None) -> dict:
    # Signed in, the owner also reaches their own hidden or sold listing; others still see only listings for sale.
    listing = await repo.fetch_listing_by_id(listing_id, user.access_token if user else None)
    if listing is None:
        raise HTTPException(status_code=404, detail="Listing not found")
    return _for_viewer(await _with_availability([listing], user.access_token if user else None), user)[0]


async def fetch_filter_options() -> dict:
    """The cities and the price range of what is for sale now, for the market's filters (D20): a city or a price is
    never a list kept in the app. Cities are told apart ignoring case and spaces ("Okara", "okara ") and listed by
    name."""
    locations, lowest, highest = await repo.fetch_filter_option_rows()
    cities: dict[str, str] = {}
    for row in locations:
        location = row.get("location")
        city = location.get("city") if isinstance(location, dict) else None
        if isinstance(city, str) and city.strip():
            cities.setdefault(city.strip().casefold(), city.strip())
    return {
        "cities": sorted(cities.values(), key=str.casefold),
        "min_price": lowest["price"] if lowest else None,
        "max_price": highest["price"] if highest else None,
    }


def _category_in(category: dict, language: Language) -> dict:
    """The category with `name` in the request's language (D21): the Urdu name replaces the English one in the same
    field when there is one, so the response shape is the same in both languages. `name_ur` stays out of the answer
    (the response models drop it). Only the text changes: filtering and linking use the id and the slug, never the
    name, so a translated name cannot break a filter."""
    return {**category, "name": pick(category["name"], category.get("name_ur"), language)}


def listings_in(listings: list[dict], language: Language) -> list[dict]:
    """Browse, detail and moderation listings with their embedded category name in the request's language (D21)."""
    for listing in listings:
        if isinstance(listing.get("category"), dict):
            listing["category"] = _category_in(listing["category"], language)
    return listings


# Lists all categories, each name in the given language (D21). Everyone reads the request's language, the admin
# included (D21 amendment, 2026-11-28): the admin's edit form reads `fetch_categories_raw` instead, so a translated
# name never reaches the English `name` column.
async def fetch_categories(language: Language = "en") -> list[dict]:
    return [_category_in(category, language) for category in await repo.fetch_categories()]


# The admin edit form's read: every category with `name` and `name_ur` untranslated (D21 amendment).
async def fetch_categories_raw() -> list[dict]:
    return await repo.fetch_categories()


# Creates a category (admin).
async def create_category(user: AuthenticatedUser, fields: dict) -> dict:
    created = await repo.create_category(user.access_token, fields)
    # The audit row is written atomically by the database (20261023080000).
    return created


# Updates a category (admin).
async def update_category(user: AuthenticatedUser, category_id: str, fields: dict) -> dict:
    updated = await repo.update_category(user.access_token, category_id, fields)
    # The audit row is written atomically by the database (20261023080000).
    return updated


# Deletes a category (admin).
async def delete_category(user: AuthenticatedUser, category_id: str) -> None:
    await repo.delete_category(user.access_token, category_id)
    # The audit row is written atomically by the database (20261023080000).


# Lists all crops.
async def fetch_crops() -> list[dict]:
    return await repo.fetch_crops()


# Creates a listing for the signed-in seller.
async def create_listing(user: AuthenticatedUser, input) -> dict:
    fields = {
        "category_id": input.category_id,
        "title": input.title,
        "description": input.description,
        "price": input.price,
        "unit": input.unit,
        "quantity": input.quantity,
        "images": input.images,
        "brand": input.brand,
        "condition": input.condition,
        "crop_compatibility": input.crop_compatibility,
        "location": _location(input.country, input.province, input.city),
        "inventory_product_id": input.inventory_product_id,
        "specifications": [spec.model_dump() for spec in input.specifications],
        "delivery_days": input.delivery_days,
    }
    try:
        return await repo.create_listing(user.access_token, user.id, fields)
    except APIError as exc:
        if _foreign_product(exc, fields):
            raise AppHTTPException(403, FOREIGN_PRODUCT, "forbidden") from exc
        raise


# Updates only the listing fields the seller sent.
async def update_listing(user: AuthenticatedUser, listing_id: str, input) -> dict:
    provided = input.model_dump(exclude_unset=True)
    if provided.get("specifications", []) is None:
        del provided["specifications"]  # the column is not nullable; an empty list clears it
    location_touched = any(k in provided for k in ("country", "province", "city"))
    fields = {k: v for k, v in provided.items() if k not in ("country", "province", "city")}
    if location_touched:
        fields["location"] = _location(provided.get("country"), provided.get("province"), provided.get("city"))
    try:
        return await repo.update_listing(user.access_token, listing_id, user.id, fields)
    except APIError as exc:
        if _foreign_product(exc, fields):
            raise AppHTTPException(403, FOREIGN_PRODUCT, "forbidden") from exc
        raise


# Deletes the seller's own listing.
async def delete_listing(user: AuthenticatedUser, listing_id: str) -> None:
    await repo.delete_listing(user.access_token, listing_id, user.id)


# Changes a listing's status as an admin moderation.
async def update_listing_status(user: AuthenticatedUser, listing_id: str, status: str) -> None:
    await repo.update_listing_status(user.access_token, listing_id, status)
    # SRDS §51 "product moderated" (BR-15).
    # The audit row is written atomically by the database (20261023080000).


# Lists all listings for admin moderation, the category names in the admin's language (D21 amendment).
async def fetch_all_listings_for_moderation(user: AuthenticatedUser, language: Language = "en") -> list[dict]:
    return listings_in(_for_viewer(await repo.fetch_all_listings_for_moderation(user.access_token), user), language)


# Records a listing view.
async def record_listing_view(user: AuthenticatedUser, listing_id: str) -> None:
    await repo.record_listing_view(user.access_token, listing_id, user.id)


# Returns the view counts of the given listings.
async def fetch_listing_view_counts(user: AuthenticatedUser, listing_ids: list[str]) -> dict[str, int]:
    return await repo.fetch_listing_view_counts(user.access_token, listing_ids)
