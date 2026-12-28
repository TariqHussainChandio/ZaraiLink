// Order API calls: checkout, list, read and change status.
import { apiFetch } from '../../../services/api/client';
import { idempotencyKeyFor, releaseIdempotencyKey } from '../../../services/api/idempotency';
import type { CheckoutRequest } from '../../../services/api/generated/types.gen';
import type { Order, OrderAction, OrderStatusHistoryEntry, OrderWithItems, StatusChange } from '../types/orders';

/**
 * Places the cart's orders. Validation, pricing, the delivery charge and the order rows are all the server's: the body
 * carries only listing ids and quantities, how to receive the goods, and the total the buyer was shown for each seller
 * (`expected_totals`), so a price or charge that changed meanwhile is refused (`checkout_changed`) instead of charged.
 */
export async function checkout(body: CheckoutRequest): Promise<Order[]> {
  // The same request submitted again (a retry after a lost response) sends the same key, so the server returns the
  // orders it already created instead of making a second set. Released on success: the next order is a new one.
  const orders = await apiFetch<Order[]>('/api/v1/orders/checkout', {
    method: 'POST',
    body,
    idempotencyKey: idempotencyKeyFor('checkout', body),
  });
  releaseIdempotencyKey('checkout', body);
  return orders;
}

// No userId param — always the caller's own orders.
export async function fetchOrdersForUser(as: 'buyer' | 'seller'): Promise<OrderWithItems[]> {
  return apiFetch('/api/v1/orders', { query: { as } });
}

// How many of the caller's orders are in each tab; the list itself comes a page at a time, so it cannot be counted here.
export async function fetchOrderCounts(as: 'buyer' | 'seller'): Promise<{ open: number; completed: number; cancelled: number }> {
  return apiFetch('/api/v1/orders/counts', { query: { as } });
}

// Fetches one order.
export async function fetchOrderById(id: string): Promise<OrderWithItems> {
  return apiFetch(`/api/v1/orders/${id}`);
}

// Fetches an order's status history.
export async function fetchOrderStatusHistory(orderId: string): Promise<OrderStatusHistoryEntry[]> {
  return apiFetch(`/api/v1/orders/${orderId}/status-history`);
}

/**
 * No `from`/`actorId` params — the client only ever states the requested destination state.
 * The backend always re-reads the order's actual current status itself (never trusts a
 * client-asserted "current state") and derives the acting user from the session token.
 */
export async function updateOrderStatus(orderId: string, change: StatusChange): Promise<void> {
  await apiFetch(`/api/v1/orders/${orderId}/status`, { method: 'PATCH', body: change });
}

/** A failed delivery, return or refund step. The database decides who may take it and when. */
export async function sendOrderAction(orderId: string, action: OrderAction): Promise<void> {
  const base = `/api/v1/orders/${orderId}`;
  switch (action.kind) {
    case 'deliveryFailed':
      return updateOrderStatus(orderId, { to: 'delivery_failed', reason: action.reason });
    case 'return':
      await apiFetch(`${base}/return`, { method: 'POST', body: { reason: action.reason } });
      return;
    case 'decide':
      await apiFetch(`${base}/return`, { method: 'PATCH', body: { approve: action.approve, reason: action.reason } });
      return;
    case 'goodsReceived':
      await apiFetch(`${base}/goods-received`, { method: 'POST', body: { resellable: action.resellable } });
      return;
    case 'refund':
      await apiFetch(`${base}/refund`, { method: 'POST', body: { amount: action.amount, method: action.method } });
      return;
    case 'confirmRefund':
      await apiFetch(`${base}/refund`, { method: 'PATCH' });
  }
}
