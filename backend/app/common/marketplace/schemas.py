"""Marketplace request and response shapes."""

from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field, StringConstraints

from app.common.schemas import Location

ListingStatus = Literal["active", "inactive", "sold"]
# The "Listing availability" contract (docs/plan.md §5): a word per listing, never the seller's stock figures.
# `unknown` when the answer could not be had (from B3, an IMS timeout), never an error.
Availability = Literal["in_stock", "low_stock", "out_of_stock", "unknown"]
# The market's sort orders (U2). "rating" puts rated listings first, most reviewed among equals.
ListingSort = Literal["newest", "price_asc", "price_desc", "rating"]


# One specification in the seller's own words, the same bounds as listing_specifications_valid (20261229080000).
class Specification(BaseModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    value: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


Specifications = Annotated[list[Specification], Field(max_length=10)]
# "Usually delivered in N days": the seller's promise, optional.
DeliveryDays = Annotated[int, Field(ge=1, le=30)]


def _blank_is_none(value: object) -> object:
    """An empty or all-space Urdu name means "no Urdu name": the admin cleared the field, and the reads then fall back
    to English (D21). The database would refuse the blank text itself (categories_name_ur_check)."""
    return None if isinstance(value, str) and not value.strip() else value


# The Urdu category name (D21), the same bounds as the database check
# `char_length(btrim(name_ur)) between 1 and 120` (20261126080000_urdu_localization.sql): trimmed, at most 120
# characters, and blank stored as null.
UrduName = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None,
    BeforeValidator(_blank_is_none),
]


# A picture in the catalog-images bucket, by its public URL.
CatalogImage = Annotated[str, Field(pattern=r"^https?://", max_length=500)]
BannerTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
BannerOrder = Annotated[int, Field(ge=0, le=999)]


# Body for creating a category. The admin writes the English and the Urdu name side by side (D21 amendment).
class CategoryInput(BaseModel):
    name: str
    name_ur: UrduName = None
    slug: str
    icon: str | None = None
    image_url: CatalogImage | None = None


# Body for editing a category; every field is optional. `name_ur: null` (or blank) clears the Urdu name.
class CategoryUpdateInput(BaseModel):
    name: str | None = None
    name_ur: UrduName = None
    slug: str | None = None
    icon: str | None = None
    # null removes the picture; leaving the field out keeps it.
    image_url: CatalogImage | None = None


# Body for creating a listing.
class ListingInput(BaseModel):
    title: str
    description: str | None = None
    category_id: str | None = None
    price: float
    unit: str
    quantity: float
    images: list[str] = []
    brand: str | None = None
    condition: str | None = None
    crop_compatibility: list[str] = []
    country: str | None = None
    province: str | None = None
    city: str | None = None
    # The dealer's IMS product this listing sells from (B3, contract "Listing availability"): availability then comes
    # from that product's stock. The database trigger guard_inventory_references refuses another dealer's product.
    inventory_product_id: str | None = None
    specifications: Specifications = []
    delivery_days: DeliveryDays | None = None


# Body for editing a listing; every field is optional.
class ListingUpdateInput(BaseModel):
    title: str | None = None
    description: str | None = None
    category_id: str | None = None
    price: float | None = None
    unit: str | None = None
    quantity: float | None = None
    images: list[str] | None = None
    brand: str | None = None
    condition: str | None = None
    crop_compatibility: list[str] | None = None
    country: str | None = None
    province: str | None = None
    city: str | None = None
    # The dealer's IMS product this listing sells from (B3, contract "Listing availability"): availability then comes
    # from that product's stock. The database trigger guard_inventory_references refuses another dealer's product.
    inventory_product_id: str | None = None
    specifications: Specifications | None = None
    delivery_days: DeliveryDays | None = None


# Body for changing a listing's status.
class UpdateListingStatusRequest(BaseModel):
    status: ListingStatus


# Body asking for the view counts of some listings.
class ViewCountsRequest(BaseModel):
    listing_ids: list[str]


# ---- response models (typed, so the published OpenAPI document matches the responses)


# A category as returned by the API.
class Category(BaseModel):
    id: str
    name: str
    slug: str
    icon: str | None = None
    image_url: str | None = None
    created_at: str


class AdminCategory(Category):
    """A category as the admin's edit form reads it (D21 amendment): both names untranslated, side by side, so the
    Rename field is never filled from a translated read. Admin routes only; public reads keep `Category`, with no
    `name_ur`."""

    name_ur: str | None = None


# A short category reference shown with a listing.
class CategoryRef(BaseModel):
    id: str
    name: str
    slug: str


# A short owner (seller) reference shown with a listing.
class OwnerRef(BaseModel):
    id: str
    full_name: str
    avatar_url: str | None = None
    # What this seller charges to deliver an order (D23); 0 is free delivery.
    delivery_charge: float = 0


class ListingFilterOptions(BaseModel):
    """What the market's filters can offer right now (D20), from the listings for sale: the cities they are in and the
    lowest and highest price. Both prices are null when nothing is for sale."""

    cities: list[str]
    min_price: float | None = None
    max_price: float | None = None


# A crop as returned by the API.
class Crop(BaseModel):
    id: str
    name: str
    category: str | None = None
    created_at: str


# A listing as returned by the API.
class Listing(BaseModel):
    id: str
    owner_id: str
    category_id: str | None = None
    title: str
    description: str | None = None
    price: float
    unit: str
    quantity: float
    images: list[str]
    status: ListingStatus
    created_at: str
    updated_at: str
    crop_compatibility: list[str]
    brand: str | None = None
    condition: str | None = None
    location: Location | None = None
    seller_role: str | None = None
    inventory_product_id: str | None = None
    specifications: list[Specification] = []
    delivery_days: int | None = None
    # Derived from visible reviews by the database; null until the first one.
    rating_avg: float | None = None
    rating_count: int = 0


class ListingWithRelations(Listing):
    """Browse, detail and moderation reads embed the category and the owner; create and update do not."""

    category: CategoryRef | None = None
    owner: OwnerRef | None = None
    # Browse and detail fill it (A4); the moderation list leaves it out.
    availability: Availability | None = None


# How many listings match the filters, for the "Show N results" button.
class ListingCount(BaseModel):
    count: int


# What a product page shows below the listing (U2).
class RelatedListings(BaseModel):
    same_seller: list[ListingWithRelations]
    similar: list[ListingWithRelations]


# A seller's public facts, for the seller block and their shop.
class SellerSummary(BaseModel):
    member_since: str
    rating_avg: float | None = None
    rating_count: int
    active_listings: int


# A guest phone's saved listings, merged into the account at sign-in.
class WishlistMergeRequest(BaseModel):
    listing_ids: Annotated[list[str], Field(max_length=100)]


class Banner(BaseModel):
    """A home banner as shoppers see it: `title` is already in the request's language."""

    id: str
    title: str
    image_url: str
    category_id: str | None = None


class AdminBanner(Banner):
    """A banner as the admin edits it: both titles untranslated, on or off, and its place in the row."""

    title_ur: str | None = None
    is_active: bool
    sort_order: int


# Body for creating a banner.
class BannerInput(BaseModel):
    title: BannerTitle
    title_ur: BannerTitle | None = None
    image_url: CatalogImage
    category_id: str | None = None
    is_active: bool = True
    sort_order: BannerOrder = 0


# Body for editing a banner; every field is optional.
class BannerUpdateInput(BaseModel):
    title: BannerTitle | None = None
    title_ur: BannerTitle | None = None
    image_url: CatalogImage | None = None
    category_id: str | None = None
    is_active: bool | None = None
    sort_order: BannerOrder | None = None


class HomeRows(BaseModel):
    """The product rows of the home screen. `popular` is by views over 30 days; `nearby` is empty without a city."""

    newest: list[ListingWithRelations]
    popular: list[ListingWithRelations]
    nearby: list[ListingWithRelations]
