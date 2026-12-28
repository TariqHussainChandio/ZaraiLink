// The buyer's wishlist, kept on the account (U2): reading it, saving and removing, and moving an older phone list over.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { fetchWishlist, mergeWishlist, setWishlisted } from '../services/listingsService';
import { queryKeys } from '../../../hooks/keys';
import { useAuthStore } from '../../../state/authStore';
import { useWishlist as usePhoneWishlist, useWishlistStore } from '../../../state/wishlistStore';
import type { ListingWithRelations } from '../types/marketplace';

/** Accounts whose phone list is being sent, so the many hearts on one screen send it once. */
const merging = new Set<string>();

/** The signed-in buyer's saved listings; anyone else has none and asks for none (D20). A list an older version kept on
 * this phone joins the account the first time it is seen, and is then dropped from the phone. */
export function useWishlist() {
  const userId = useAuthStore(state => (state.role === 'buyer' ? state.user?.id : undefined));
  const queryClient = useQueryClient();
  const onPhone = usePhoneWishlist(userId);
  const forget = useWishlistStore(state => state.clear);

  useEffect(() => {
    if (!userId || onPhone.length === 0 || merging.has(userId)) return;
    merging.add(userId);
    mergeWishlist(onPhone.map(item => item.listingId))
      .then(() => {
        forget(userId);
        return queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.wishlist(userId) });
      })
      // The phone keeps its list, and the next screen that shows a heart tries again.
      .catch(() => undefined)
      .finally(() => merging.delete(userId));
  }, [userId, onPhone, forget, queryClient]);

  const query = useQuery({
    queryKey: queryKeys.marketplace.wishlist(userId ?? ''),
    queryFn: fetchWishlist,
    enabled: !!userId,
  });
  return { userId, query };
}

/** Saves or removes a listing. The heart changes at once and goes back if the server refuses. */
export function useToggleWishlist(userId: string | undefined) {
  const queryClient = useQueryClient();
  const key = queryKeys.marketplace.wishlist(userId ?? '');
  return useMutation({
    mutationFn: ({ listing, saved }: { listing: ListingWithRelations; saved: boolean }) => setWishlisted(listing.id, saved),
    onMutate: async ({ listing, saved }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<ListingWithRelations[]>(key);
      const rest = (before ?? []).filter(item => item.id !== listing.id);
      queryClient.setQueryData(key, saved ? [listing, ...rest] : rest);
      return { before };
    },
    onError: (_error, _variables, context) => queryClient.setQueryData(key, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
