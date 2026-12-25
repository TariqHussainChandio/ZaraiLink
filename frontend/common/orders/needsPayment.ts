// Whether an order still waits for the buyer to pay, judged from its latest payment.
import type { OrderWithItems } from './types/orders';

const STILL_TO_PAY = ['pending', 'processing', 'failed', 'cancelled'];

/** True when the buyer has something to do about payment: no payment yet, or a gateway payment that is unfinished or was
 * declined. Cash on delivery is paid on arrival, and a successful or refunded payment is done, so neither counts. An older
 * server sends no payments; then the order is treated as unpaid, as before. */
export function orderNeedsPayment(
  order: Pick<OrderWithItems, 'payments'>,
): boolean {
  if (!order.payments) return true;
  const latest = [...order.payments].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  )[0];
  if (!latest) return true;
  return latest.method !== 'cod' && STILL_TO_PAY.includes(latest.status);
}
