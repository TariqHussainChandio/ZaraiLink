"""Marketplace routes: listings, categories, crops and listing views."""

from fastapi import APIRouter, Depends

from app.auth.dependencies import (
    AuthenticatedUser,
    get_optional_user,
    require_admin,
    require_authenticated_user,
)
from app.common.language import Language, get_language
from app.common.marketplace import service
from app.common.marketplace.repository import ListingFilters
from app.common.marketplace.schemas import (
    AdminBanner,
    AdminCategory,
    Banner,
    BannerInput,
    BannerUpdateInput,
    Category,
    CategoryInput,
    CategoryUpdateInput,
    Crop,
    HomeRows,
    Listing,
    ListingCount,
    ListingFilterOptions,
    ListingInput,
    ListingSort,
    ListingUpdateInput,
    ListingWithRelations,
    RelatedListings,
    SellerSummary,
    UpdateListingStatusRequest,
    ViewCountsRequest,
    WishlistMergeRequest,
)
from app.common.pagination import Page, paginate, paginate_feed

router = APIRouter(prefix="/api/v1/marketplace", tags=["marketplace"])

# Public reads — `grant select on public.listings/categories/crops to anon`; browsing the
# marketplace has never required being signed in.


# Lists listings for browsing, with filters and paging.
@router.get("/listings", response_model=list[ListingWithRelations])
async def list_listings(
    filters: ListingFilters = Depends(),
    sort: ListingSort = "newest",
    page: int = 0,
    pg: Page = Depends(paginate_feed),
    user: AuthenticatedUser | None = Depends(get_optional_user),
    language: Language = Depends(get_language),
) -> list[dict]:
    # `category_id` filters by id; the category name is only translated for display afterwards (D21).
    listings = await service.fetch_listings(filters, sort, page, user)
    return pg.finish(service.listings_in(listings, language))


# How many listings match, for the filter sheet's button. Before /listings/{listing_id}, like filter-options.
@router.get("/listings/count", response_model=ListingCount)
async def count_listings(filters: ListingFilters = Depends()) -> dict:
    return {"count": await service.count_listings(filters)}


# Admin: lists all listings for moderation.
@router.get("/listings/moderation", response_model=list[ListingWithRelations])
async def list_listings_for_moderation(
    user: AuthenticatedUser = Depends(require_admin),
    page: Page = Depends(paginate),
    language: Language = Depends(get_language),
) -> list[dict]:
    # A display read: the category names follow the admin's language like everyone's (D21 amendment).
    return page.finish(await service.fetch_all_listings_for_moderation(user, language))


# Declared before /listings/{listing_id}, which would otherwise take "filter-options" for an id. Public, like browsing.
@router.get("/listings/filter-options", response_model=ListingFilterOptions)
async def get_listing_filter_options() -> dict:
    return await service.fetch_filter_options()


# Returns one listing; others than the owner see it only while it is for sale.
@router.get("/listings/{listing_id}", response_model=ListingWithRelations)
async def get_listing(
    listing_id: str,
    user: AuthenticatedUser | None = Depends(get_optional_user),
    language: Language = Depends(get_language),
) -> dict:
    return service.listings_in([await service.fetch_listing_by_id(listing_id, user)], language)[0]


# More from this seller and similar listings, under a product page.
@router.get("/listings/{listing_id}/related", response_model=RelatedListings)
async def get_related_listings(
    listing_id: str,
    user: AuthenticatedUser | None = Depends(get_optional_user),
    language: Language = Depends(get_language),
) -> dict:
    related = await service.fetch_related(listing_id, user)
    return {name: service.listings_in(listings, language) for name, listings in related.items()}


# A seller's public facts.
@router.get("/sellers/{seller_id}", response_model=SellerSummary)
async def get_seller_summary(seller_id: str) -> dict:
    return await service.fetch_seller_summary(seller_id)


# The signed-in buyer's saved listings.
@router.get("/wishlist", response_model=list[ListingWithRelations])
async def list_wishlist(
    user: AuthenticatedUser = Depends(require_authenticated_user),
    page: Page = Depends(paginate),
    language: Language = Depends(get_language),
) -> list[dict]:
    return page.finish(service.listings_in(await service.fetch_wishlist(user), language))


# Adds a phone's saved list to the account.
@router.post("/wishlist/merge", status_code=204)
async def merge_wishlist(
    request: WishlistMergeRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> None:
    await service.merge_wishlist(user, request.listing_ids)


# Saves one listing; saving it twice changes nothing.
@router.put("/wishlist/{listing_id}", status_code=204)
async def add_to_wishlist(listing_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.add_to_wishlist(user, listing_id)


# Removes one saved listing.
@router.delete("/wishlist/{listing_id}", status_code=204)
async def remove_from_wishlist(listing_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.remove_from_wishlist(user, listing_id)


# Creates a listing for the signed-in seller.
@router.post("/listings", response_model=Listing)
async def create_listing(request: ListingInput, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.create_listing(user, request)


# Updates the seller's own listing.
@router.patch("/listings/{listing_id}", response_model=Listing)
async def update_listing(
    listing_id: str, request: ListingUpdateInput, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict:
    return await service.update_listing(user, listing_id, request)


# Deletes the seller's own listing.
@router.delete("/listings/{listing_id}", status_code=204)
async def delete_listing(listing_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.delete_listing(user, listing_id)


# Admin moderation of a listing's status, audited, matching the listings policy's admin branch (migration
# 20260928090000); an admin cannot edit or delete the listing. No second factor (D19).
@router.patch("/listings/{listing_id}/status", status_code=204)
async def update_listing_status(
    listing_id: str, request: UpdateListingStatusRequest, user: AuthenticatedUser = Depends(require_admin)
) -> None:
    await service.update_listing_status(user, listing_id, request.status)


# Lists all categories (public), each name in the request's language for every caller, the admin included (D21
# amendment, 2026-11-28). `name_ur` never appears here; the admin's edit form reads /admin/categories.
@router.get("/categories", response_model=list[Category])
async def list_categories(page: Page = Depends(paginate), language: Language = Depends(get_language)) -> list[dict]:
    return page.finish(await service.fetch_categories(language))


# Admin: every category with `name` and `name_ur` untranslated, whatever the request language, for the bilingual edit
# form (D21 amendment): Rename is filled from the raw English, so a translated name is never saved as the English one.
# The categories table is public, so the read needs no admin token; the route gate is what keeps it admin-only.
@router.get("/admin/categories", response_model=list[AdminCategory], dependencies=[Depends(require_admin)])
async def list_categories_for_admin(page: Page = Depends(paginate)) -> list[dict]:
    return page.finish(await service.fetch_categories_raw())


# Category changes are admin writes, audited as category_changed (SRDS §51, BR-15); a `name_ur` change too, since the
# audit trigger records the changed columns. The answer is the raw row, like the admin read.
@router.post("/categories", response_model=AdminCategory)
async def create_category(request: CategoryInput, user: AuthenticatedUser = Depends(require_admin)) -> dict:
    unset = {"image_url"} if request.image_url is None else None
    return await service.create_category(user, request.model_dump(exclude=unset))


# Admin: updates a category.
@router.patch("/categories/{category_id}", response_model=AdminCategory)
async def update_category(
    category_id: str, request: CategoryUpdateInput, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.update_category(user, category_id, request.model_dump(exclude_unset=True))


# Admin: deletes a category.
@router.delete("/categories/{category_id}", status_code=204)
async def delete_category(category_id: str, user: AuthenticatedUser = Depends(require_admin)) -> None:
    await service.delete_category(user, category_id)


# The home screen's product rows: newest, most viewed, and newest in `city`.
@router.get("/home", response_model=HomeRows)
async def get_home_rows(
    city: str | None = None,
    user: AuthenticatedUser | None = Depends(get_optional_user),
    language: Language = Depends(get_language),
) -> dict:
    rows = await service.fetch_home_rows(city, user)
    return {name: service.listings_in(listings, language) for name, listings in rows.items()}


# The home banners that are on (public), titles in the request's language.
@router.get("/banners", response_model=list[Banner])
async def list_banners(language: Language = Depends(get_language)) -> list[dict]:
    return await service.fetch_banners(language)


# Admin: every banner with both titles. Banner changes are admin writes, audited as reference_data_changed (BR-15).
@router.get("/admin/banners", response_model=list[AdminBanner])
async def list_banners_for_admin(user: AuthenticatedUser = Depends(require_admin)) -> list[dict]:
    return await service.fetch_banners_for_admin(user)


# Admin: adds a banner.
@router.post("/banners", response_model=AdminBanner)
async def create_banner(request: BannerInput, user: AuthenticatedUser = Depends(require_admin)) -> dict:
    return await service.create_banner(user, request.model_dump())


# Admin: changes a banner.
@router.patch("/banners/{banner_id}", response_model=AdminBanner)
async def update_banner(
    banner_id: str, request: BannerUpdateInput, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.update_banner(user, banner_id, request.model_dump(exclude_unset=True))


# Admin: removes a banner.
@router.delete("/banners/{banner_id}", status_code=204)
async def delete_banner(banner_id: str, user: AuthenticatedUser = Depends(require_admin)) -> None:
    await service.delete_banner(user, banner_id)


# Lists all crops (public).
@router.get("/crops", response_model=list[Crop])
async def list_crops(page: Page = Depends(paginate)) -> list[dict]:
    return page.finish(await service.fetch_crops())


# Records a view of a listing by the signed-in user.
@router.post("/listings/{listing_id}/views", status_code=204)
async def record_listing_view(listing_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.record_listing_view(user, listing_id)


# Returns the view counts of a set of listings.
@router.post("/listings/view-counts", response_model=dict[str, int])
async def get_listing_view_counts(
    request: ViewCountsRequest, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict[str, int]:
    return await service.fetch_listing_view_counts(user, request.listing_ids)
