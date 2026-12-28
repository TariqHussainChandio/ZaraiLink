// Order hooks: queries and mutations for orders, checkout and status changes.
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  checkout,
  fetchOrderById,
  fetchOrdersForUser,
  fetchOrderStatusHistory,
  sendOrderAction,
  updateOrderStatus,
  fetchOrderCounts,
} from '../services/ordersService';
import { fetchListingById } from '../../marketplace';
import { fetchPaymentByOrderId } from '../../payments';
import { fetchReviewByOrderId } from '../../reviews';
import type { CheckoutRequest } from '../../../services/api/generated/types.gen';
import { ApiError } from '../../../services/api/errors';
import type { OrderAction, StatusChange } from '../types/orders';
import type { CartListings } from '../utils/cartGroups';
import { syncCart } from '../cartSync';
import { putCartLine } from '../services/cartService';
import { useCartStore } from '../../../state/cartStore';
import { useInvalidateOrders } from '../../../hooks/invalidation';
import { queryKeys } from '../../../hooks/keys';

/** The signed-in user's orders as buyer or as seller (the same cache entry the order history screen reads). */
export function useOrders(segment: 'buyer' | 'seller', enabled = true) {
  return useQuery({
    queryKey: queryKeys.orders.list(segment),
    queryFn: () => fetchOrdersForUser(segment),
    enabled,
  });
}

/** The current copy of each listing in the cart, by listing id: today's price (the server charges that, not the price saved
 * when the item was added), the seller's name and town for a card title, and whether it is still on sale. Shares the cache
 * of the listing screen, so a listing just viewed is not fetched twice. A listing that could not be loaded is absent and
 * the cart falls back to what it saved. */
export function useCartListings(listingIds: string[]): { listings: CartListings; loading: boolean; retry: () => void } {
  const results = useQueries({
    queries: listingIds.map(id => ({ queryKey: queryKeys.marketplace.listing(id), queryFn: () => fetchListingById(id) })),
  });
  // Built on each render: a handful of entries, and React Query already keeps each listing's data stable.
  const map: CartListings = new Map();
  listingIds.forEach((id, index) => {
    const listing = results[index]?.data;
    if (listing) map.set(id, listing);
  });
  return {
    listings: map,
    loading: results.some(result => result.isLoading),
    retry: () => results.forEach(result => result.isError && result.refetch()),
  };
}

/** An order with its timeline, payment and review: what the order screen shows, fetched together. */
export function useOrderCounts(segment: 'buyer' | 'seller', enabled: boolean) {
  return useQuery({ queryKey: queryKeys.orders.counts(segment), queryFn: () => fetchOrderCounts(segment), enabled });
}

export function useOrderDetail(orderId: string) {
  return useQuery({
    queryKey: queryKeys.orders.detail(orderId),
    queryFn: async () => {
      const [order, history, payment, review] = await Promise.all([
        fetchOrderById(orderId),
        fetchOrderStatusHistory(orderId),
        fetchPaymentByOrderId(orderId),
        fetchReviewByOrderId(orderId),
      ]);
      return { order, history, payment, review };
    },
  });
}

/** What the payment screens need: the order's amounts (BR-09: products and delivery on their own lines), who the seller is,
 * and any payment already started for it. Waits for an order id, so a screen can ask before it knows the payment's order. */
export function useOrderPaymentContext(orderId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.payments.forOrder(orderId),
    queryFn: async () => {
      const [order, existingPayment] = await Promise.all([fetchOrderById(orderId), fetchPaymentByOrderId(orderId)]);
      return {
        orderTotal: order.total,
        productSubtotal: order.product_subtotal,
        deliveryCharge: order.delivery_charge,
        sellerName: order.seller?.full_name ?? null,
        existingPayment,
        // The seller has accepted: an online payment can no longer be chosen (the database refuses it).
        cashOnly: order.status === 'confirmed',
      };
    },
    staleTime: 0,
    enabled: enabled && orderId !== '',
  });
}

/** An order status change shows in the order list, the detail screen, the payment screens and the dashboards. */
export function useUpdateOrderStatus(orderId: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({ mutationFn: (change: StatusChange) => updateOrderStatus(orderId, change), onSuccess: invalidate });
}

/** A return or refund step also moves payments and stock, so the same screens are stale afterwards. */
export function useOrderAction(orderId: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({ mutationFn: (action: OrderAction) => sendOrderAction(orderId, action), onSuccess: invalidate });
}

/** Asks again for the cart's listings and checks. The cart is a tab and stays mounted, so without this a seller's new
 * price or sold-out listing would not show on coming back to it. */
export function useRefreshCart() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.cart.all });
    useCartStore.getState().items.forEach(item => queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.listing(item.listingId) }));
  }, [queryClient]);
}

/** The server's check of each cart line, by listing id (a signed-in buyer only). Runs again when the cart changes. */
export function useCartCheck(enabled: boolean) {
  const signature = useCartStore(state => state.items.map(item => `${item.listingId}:${item.quantity}`).join(','));
  const query = useQuery({
    queryKey: queryKeys.cart.check(signature),
    queryFn: syncCart,
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
  const accept = useMutation({
    mutationFn: ({ listingId, quantity }: { listingId: string; quantity: number }) => putCartLine(listingId, quantity, true),
    onSuccess: () => query.refetch(),
  });
  const problems = new Map((query.data ?? []).map(line => [line.listing_id, line.problem]));
  return { problems, acceptPrice: accept.mutate };
}

// Places the orders from the cart, then refreshes the order lists.
export function useCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CheckoutRequest) => checkout(request),
    // Checkout takes stock, so the feed and listing pages are stale too.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all }),
      ]),
    // A price or delivery charge moved: load the listings again so the screen shows what would be charged now.
    onError: error => {
      if (error instanceof ApiError && error.code === 'checkout_changed') {
        return queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all });
      }
      return undefined;
    },
  });
}
