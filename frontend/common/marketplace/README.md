# common/marketplace (app)

Listings: browse and search, detail, create, edit and the seller's own listings; categories and crops.

- **Owner lane:** `zl-commerce` (docs/plan.md §3)
- **SRDS:** §26–§29
- **API side:** [`backend/app/common/marketplace`](../../../backend/app/common/marketplace/README.md)

## Public API

Other modules import only what [`index.ts`](index.ts) exports; the reality gate's `module-boundary` rule fails a deep import. Today: `useCrops`, `useListingOptions`, `deleteCategory`, `fetchListingById`, `updateListingStatus`, `FetchListingsParams`, `ListingStatus`, `ListingWithRelations`, and `digitsOnly` / `parseWhole` (a typed "1,500" is 1500, never 0; the cart and checkout use them too).

## Inside

`components/` · `hooks/` · `screens/` (5) · `services/` · `types/`. Tests sit beside the code they test.
