// Listing API calls and listing photo uploads.
import type { PickedPhoto } from '../../../utils/photoPicker';
import { extensionFromMimeType } from '../../../utils/mimeExtension';
import { apiFetch } from '../../../services/api/client';
import { supabase } from '../../../services/supabase/client';
import type {
  Banner,
  Category,
  HomeRows,
  Crop,
  Listing,
  ListingFilterOptions,
  ListingSort,
  ListingStatus,
  ListingWithRelations,
  RelatedListings,
  SellerSummary,
  Specification,
} from '../types/marketplace';
import type { Role } from '../../constants/roles';

// Filters for the listings list.
export interface FetchListingsParams {
  categoryId?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sellerRole?: Role;
  city?: string;
  cropName?: string;
  page?: number;
  ownerId?: string;
  sort?: ListingSort;
}

// The filters as the API names them.
function toQuery({ categoryId, search, minPrice, maxPrice, sellerRole, city, cropName, ownerId }: FetchListingsParams) {
  return {
    category_id: categoryId,
    search,
    min_price: minPrice,
    max_price: maxPrice,
    seller_role: sellerRole,
    city,
    crop_name: cropName,
    owner_id: ownerId,
  };
}

// Fetches the listings that match the filters.
export async function fetchListings(params: FetchListingsParams = {}): Promise<ListingWithRelations[]> {
  return apiFetch('/api/v1/marketplace/listings', {
    query: { ...toQuery(params), page: params.page, sort: params.sort },
  });
}

// How many listings the market would show for these filters.
export async function fetchListingCount(params: FetchListingsParams): Promise<number> {
  const { count } = await apiFetch<{ count: number }>('/api/v1/marketplace/listings/count', { query: toQuery(params) });
  return count;
}

// More from the same seller, and similar listings.
export async function fetchRelatedListings(id: string): Promise<RelatedListings> {
  return apiFetch(`/api/v1/marketplace/listings/${id}/related`);
}

// A seller's public facts.
export async function fetchSellerSummary(sellerId: string): Promise<SellerSummary> {
  return apiFetch(`/api/v1/marketplace/sellers/${sellerId}`);
}

// The signed-in buyer's saved listings.
export async function fetchWishlist(): Promise<ListingWithRelations[]> {
  return apiFetch('/api/v1/marketplace/wishlist');
}

// Saves or removes one listing.
export async function setWishlisted(listingId: string, saved: boolean): Promise<void> {
  await apiFetch(`/api/v1/marketplace/wishlist/${listingId}`, { method: saved ? 'PUT' : 'DELETE' });
}

// Adds the list an older app kept on this phone to the account.
export async function mergeWishlist(listingIds: string[]): Promise<void> {
  await apiFetch('/api/v1/marketplace/wishlist/merge', { method: 'POST', body: { listing_ids: listingIds } });
}

// The home screen's rows; `city` fills the nearby one.
export async function fetchHomeRows(city?: string): Promise<HomeRows> {
  return apiFetch('/api/v1/marketplace/home', { query: { city } });
}

// The home banners that are on.
export async function fetchBanners(): Promise<Banner[]> {
  return apiFetch('/api/v1/marketplace/banners');
}

// Fetches one listing by id.
export async function fetchListingById(
  id: string,
): Promise<ListingWithRelations> {
  return apiFetch(`/api/v1/marketplace/listings/${id}`);
}

/** The cities and the lowest and highest price of the listings for sale now, for the market's filters (D20). */
export async function fetchListingFilterOptions(): Promise<ListingFilterOptions> {
  return apiFetch('/api/v1/marketplace/listings/filter-options');
}

// Fetches all categories.
export async function fetchCategories(): Promise<Category[]> {
  return apiFetch('/api/v1/marketplace/categories');
}

// Deletes a category (admin).
export async function deleteCategory(id: string): Promise<void> {
  await apiFetch(`/api/v1/marketplace/categories/${id}`, { method: 'DELETE' });
}

// Fetches all crops.
export async function fetchCrops(): Promise<Crop[]> {
  return apiFetch('/api/v1/marketplace/crops');
}

// Inputs for creating or editing a listing.
export interface ListingInput {
  title: string;
  description: string;
  categoryId: string | null;
  price: number;
  unit: string;
  quantity: number;
  images: string[];
  brand: string | null;
  condition: string | null;
  cropCompatibility: string[];
  country: string | null;
  province: string | null;
  city: string | null;
  /** D8: the dealer's own inventory product to link, or null to unlink. The server refuses another dealer's (403). */
  inventoryProductId?: string | null;
  specifications?: Specification[];
  deliveryDays?: number | null;
}

// Converts form input to the API's field names, sending only the given fields.
function toApiListing(input: Partial<ListingInput>) {
  return {
    ...(input.title !== undefined && { title: input.title }),
    ...(input.description !== undefined && { description: input.description }),
    ...(input.categoryId !== undefined && { category_id: input.categoryId }),
    ...(input.price !== undefined && { price: input.price }),
    ...(input.unit !== undefined && { unit: input.unit }),
    ...(input.quantity !== undefined && { quantity: input.quantity }),
    ...(input.images !== undefined && { images: input.images }),
    ...(input.brand !== undefined && { brand: input.brand }),
    ...(input.condition !== undefined && { condition: input.condition }),
    ...(input.cropCompatibility !== undefined && {
      crop_compatibility: input.cropCompatibility,
    }),
    ...(input.country !== undefined && { country: input.country }),
    ...(input.province !== undefined && { province: input.province }),
    ...(input.city !== undefined && { city: input.city }),
    ...(input.specifications !== undefined && { specifications: input.specifications }),
    ...(input.deliveryDays !== undefined && { delivery_days: input.deliveryDays }),
    ...(input.inventoryProductId !== undefined && {
      inventory_product_id: input.inventoryProductId,
    }),
  };
}

// No ownerId param — the backend always uses the caller's own id.
export async function createListing(input: ListingInput): Promise<Listing> {
  return apiFetch('/api/v1/marketplace/listings', {
    method: 'POST',
    body: toApiListing(input),
  });
}

// Updates a listing.
export async function updateListing(
  id: string,
  input: Partial<ListingInput>,
): Promise<Listing> {
  return apiFetch(`/api/v1/marketplace/listings/${id}`, {
    method: 'PATCH',
    body: toApiListing(input),
  });
}

// Deletes a listing.
export async function deleteListing(id: string): Promise<void> {
  await apiFetch(`/api/v1/marketplace/listings/${id}`, { method: 'DELETE' });
}

/**
 * Admin moderation: reuses `active`/`inactive` rather than a separate "flagged" state. Its two
 * callers (`ListingModerationScreen`, `ReportsScreen`) are both admin-only contexts — kept
 * admin-only server-side too, even though RLS alone would also permit the owner. No `actorId`
 * param — derived from the verified session token.
 */
export async function updateListingStatus(
  id: string,
  status: ListingStatus,
): Promise<void> {
  await apiFetch(`/api/v1/marketplace/listings/${id}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

// Fetches all listings for admin moderation.
export async function fetchAllListingsForModeration(): Promise<
  ListingWithRelations[]
> {
  return apiFetch('/api/v1/marketplace/listings/moderation');
}

/** Records a view of a listing. Callers should skip this for the listing's own owner. No
 * `viewerId` param — always the caller's own id. */
export async function recordListingView(listingId: string): Promise<void> {
  await apiFetch(`/api/v1/marketplace/listings/${listingId}/views`, {
    method: 'POST',
  });
}

/** Owner-only under RLS; used by farmer/dealer analytics, never shown to buyers. */
export async function fetchListingViewCounts(
  listingIds: string[],
): Promise<Record<string, number>> {
  if (listingIds.length === 0) return {};
  return apiFetch('/api/v1/marketplace/listings/view-counts', {
    method: 'POST',
    body: { listing_ids: listingIds },
  });
}

// Uploads listing photos to storage and returns their URLs.
export async function uploadListingImages(
  userId: string,
  images: PickedPhoto[],
): Promise<string[]> {
  const urls: string[] = [];

  for (const image of images) {
    if (!image.uri) continue;

    const extension = extensionFromMimeType(image.mimeType);
    const path = `${userId}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${extension}`;

    const response = await fetch(image.uri);
    const arrayBuffer = await response.arrayBuffer();

    const { error } = await supabase.storage
      .from('listing-images')
      .upload(path, arrayBuffer, {
        contentType: image.mimeType ?? 'image/jpeg',
      });

    if (error) throw error;

    const { data } = supabase.storage.from('listing-images').getPublicUrl(path);
    urls.push(data.publicUrl);
  }

  return urls;
}
