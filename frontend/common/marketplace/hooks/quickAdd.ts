// Adding one of a listing to the cart from a card or a product page, and who may.
import { useAuthStore } from '../../../state/authStore';
import { useCartStore } from '../../../state/cartStore';
import { hapticTap } from '../../../utils/haptics';
import type { ListingWithRelations } from '../types/marketplace';

/** D9: farmers, buyers and dealers buy; a guest may fill a cart (D18). Nobody buys their own listing. */
export function useCanBuy() {
  const userId = useAuthStore(state => state.user?.id);
  const role = useAuthStore(state => state.role);
  const buyer = !userId || role === 'buyer' || role === 'farmer' || role === 'dealer';
  return (listing: ListingWithRelations) =>
    buyer && listing.owner_id !== userId && listing.availability !== 'out_of_stock';
}

/** Puts `quantity` of the listing in the cart. */
export function useAddToCart() {
  const addItem = useCartStore(state => state.addItem);
  return (listing: ListingWithRelations, quantity = 1) => {
    addItem(
      {
        listingId: listing.id,
        sellerId: listing.owner_id,
        title: listing.title,
        price: listing.price,
        unit: listing.unit,
        image: listing.images[0] ?? null,
      },
      quantity,
    );
    hapticTap();
  };
}
