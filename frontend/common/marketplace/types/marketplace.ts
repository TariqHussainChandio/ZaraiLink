// Marketplace types: categories, crops and listings.
import type { GeoLocation } from '../../types/referenceData';

// A product category.
export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  /** The admin's picture of the category; its icon shows without one. */
  image_url?: string | null;
  created_at: string;
}

// One specification of a product, such as Weight: 40 kg.
export interface Specification {
  label: string;
  value: string;
}

/** How the market can be ordered. */
export type ListingSort = 'newest' | 'price_asc' | 'price_desc' | 'rating';

// The states a listing can be in.
export type ListingStatus = 'active' | 'inactive' | 'sold';

// A crop.
export interface Crop {
  id: string;
  name: string;
  category: string | null;
}

// A listing as stored.
export interface Listing {
  id: string;
  owner_id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  price: number;
  unit: string;
  quantity: number;
  images: string[];
  status: ListingStatus;
  /** Crop names (not ids) a listing applies to — matches the `text[]` column. */
  crop_compatibility: string[];
  brand: string | null;
  condition: string | null;
  location: GeoLocation | null;
  /** Denormalized from the owner's profile at insert time — see set_listings_seller_role. */
  seller_role: 'farmer' | 'buyer' | 'dealer' | 'expert' | 'admin' | null;
  /** The dealer's inventory product this listing sells (D8): its availability then comes from that product's stock.
   * Null for an unlinked listing and for every non-dealer listing. */
  inventory_product_id: string | null;
  /** The seller's own words, at most ten (U2). */
  specifications?: Specification[];
  /** "Usually delivered in N days", when the seller says. */
  delivery_days?: number | null;
  /** From visible reviews, kept by the database; null until the first one. */
  rating_avg?: number | null;
  rating_count?: number;
  created_at: string;
  updated_at: string;
}

/** A listing's stock as a buyer may know it (A4, the "Listing availability" contract): a word, never the seller's
 * figures. `unknown` when the answer could not be had. */
type Availability = 'in_stock' | 'low_stock' | 'out_of_stock' | 'unknown';

/** Listing joined with its category and owner profile, as returned by `fetchListings`/`fetchListingById`. */
export interface ListingWithRelations extends Listing {
  /** Browse and detail carry it; the admin's moderation list does not. */
  availability?: Availability | null;
  category: Pick<Category, 'id' | 'name' | 'slug'> | null;
  owner: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    /** What this seller charges to deliver one order (BR-09); 0 is free. */
    delivery_charge?: number;
  } | null;
}

/** A dealer's inventory product as the listing form offers it for linking (D8): only what the picker shows. */
export interface LinkableInventoryProduct {
  id: string;
  sku: string;
  name: string;
  unit: string;
  is_active: boolean;
}

// D20: what the market's filters can offer right now (the cities and price range of what is for sale). The generated
// contract is the source of truth.
export type { ListingFilterOptions } from '../../../services/api/generated/types.gen';

// What a product page shows below the listing.
export interface RelatedListings {
  same_seller: ListingWithRelations[];
  similar: ListingWithRelations[];
}

// A seller's public facts.
export interface SellerSummary {
  member_since: string;
  rating_avg: number | null;
  rating_count: number;
  active_listings: number;
}

// A home banner, its title already in the reader's language.
export interface Banner {
  id: string;
  title: string;
  image_url: string;
  category_id: string | null;
}

// The product rows of the home screen.
export interface HomeRows {
  newest: ListingWithRelations[];
  popular: ListingWithRelations[];
  nearby: ListingWithRelations[];
}
