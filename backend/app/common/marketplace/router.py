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
from app.common.marketplace.schemas import (
    AdminCategory,
    Category,
    CategoryInput,
    CategoryUpdateInput,
    Crop,
    Listing,
    ListingFilterOptions,
    ListingInput,
    ListingUpdateInput,
    ListingWithRelations,
    UpdateListingStatusRequest,
    ViewCountsRequest,
)
from app.common.pagination import Page, paginate, paginate_feed

router = APIRouter(prefix="/api/v1/marketplace", tags=["marketplace"])

# Public reads — `grant select on public.listings/categories/crops to anon`; browsing the
# marketplace has never required being signed in.


# Lists listings for browsing, with filters and paging.
@router.get("/listings", response_model=list[ListingWithRelations])
async def list_listings(
    category_id: str | None = None,
    search: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    seller_role: str | None = None,
    city: str | None = None,
    crop_name: str | None = None,
    page: int = 0,
    owner_id: str | None = None,
    pg: Page = Depends(paginate_feed),
    user: AuthenticatedUser | None = Depends(get_optional_user),
    language: Language = Depends(get_language),
) -> list[dict]:
    # `category_id` filters by id; the category name is only translated for display afterwards (D21).
    listings = await service.fetch_listings(
        category_id, search, min_price, max_price, seller_role, city, crop_name, page, owner_id, user
    )
    return pg.finish(service.listings_in(listings, language))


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
    return await service.create_category(user, request.model_dump())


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
