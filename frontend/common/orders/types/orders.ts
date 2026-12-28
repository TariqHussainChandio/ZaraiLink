// The order's statuses. See ALLOWED_TRANSITIONS in backend/app/common/orders/service.py for which moves are reachable
// and by whom (docs/plan-orders-o2.md). `expired` is written by the database's scheduled job alone.
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'ready'
  | 'dispatched'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'rejected'
  | 'payment_failed'
  | 'disputed'
  | 'refunded'
  | 'expired'
  // An online order the seller does not have yet (O3).
  | 'awaiting_payment'
  // The goods did not reach the buyer, and goods that came back to the seller (O4).
  | 'delivery_failed'
  | 'returned';

export type RefundMethod = 'cash' | 'bank_transfer' | 'jazzcash' | 'easypaisa';

/** A buyer's request to send a whole order back. */
interface OrderReturn {
  status: 'requested' | 'approved' | 'rejected' | 'received';
  reason: string;
  decision_reason?: string | null;
}

/** Money the seller says they paid back to the buyer directly (BR-11). */
interface OrderRefund {
  amount: number;
  method: RefundMethod;
  sent_at: string;
  confirmed_at?: string | null;
}

/** One step of a failed delivery, return or refund. */
export type OrderAction =
  | { kind: 'deliveryFailed'; reason: string }
  | { kind: 'return'; reason: string }
  | { kind: 'decide'; approve: boolean; reason?: string }
  | { kind: 'goodsReceived'; resellable: boolean }
  | { kind: 'refund'; amount: number; method: RefundMethod }
  | { kind: 'confirmRefund' };

// What is asked for: the status, the reason the other side reads, and with `delivered` whether the cash came too.
export interface StatusChange {
  to: OrderStatus;
  reason?: string;
  cash_collected?: boolean;
  /** With `dispatched`: the dealer's storage place the goods leave from. */
  location_id?: string;
}

/** How the buyer receives an order: brought to them, or collected from the seller. */
export type Fulfilment = 'delivery' | 'pickup';

// One order: products subtotal, delivery charge (BR-09) and total.
export interface Order {
  id: string;
  buyer_id: string;
  seller_id: string;
  status: OrderStatus;
  /** Sum of order_items. Never includes delivery_charge (BR-09). */
  product_subtotal: number;
  /** Separately agreed delivery amount; 0 when delivery is coordinated outside the platform. */
  delivery_charge: number;
  /** Generated: product_subtotal + delivery_charge. */
  total: number;
  /** The number people read out; show it through `orderNumberLabel`. */
  order_number: number;
  fulfilment: Fulfilment;
  /** Null for a collected order, for one placed before addresses were recorded, and once a deleted account's order has
   * finished. */
  delivery_address?: string | null;
  delivery_city?: string | null;
  contact_phone?: string | null;
  buyer_note?: string | null;
  /** The buyer's or seller's reason for rejecting, cancelling or disputing; the admin's is admin_action_reason. */
  status_reason?: string | null;
  admin_action_reason?: string | null;
  /** When the buyer said the goods arrived; an unpaid order then waits for the cash. */
  /** When the seller got the order; empty while an online order is unpaid. */
  submitted_at?: string | null;
  delivered_at?: string | null;
  received_at?: string | null;
  /** When a pending order expires, or a delivered, paid one completes by itself. */
  deadline_at?: string | null;
  /** Until when the buyer may report a problem; null once disputed or before dispatch. */
  dispute_until?: string | null;
  created_at: string;
  updated_at: string;
}

// One item of an order.
interface OrderItem {
  id: string;
  order_id: string;
  listing_id: string | null;
  quantity: number;
  unit_price: number;
  /** The listing's title and unit as they were when the order was placed. */
  title?: string | null;
  unit?: string | null;
  /** The listing's first photo when the order was placed. */
  image_url?: string | null;
  created_at: string;
}

// An order with its items, buyer and seller.
export interface OrderWithItems extends Order {
  order_items: (OrderItem & { listing: { title: string; unit: string } | null })[];
  buyer: { id: string; full_name: string } | null;
  seller: { id: string; full_name: string } | null;
  /** The order's payments (method, status, when), so a list can tell "still to pay" from paid. Absent from an older server. */
  payments?: { method: string; status: string; created_at: string }[];
  order_return?: OrderReturn | null;
  refund?: OrderRefund | null;
}

// One change in an order's status.
export interface OrderStatusHistoryEntry {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  created_at: string;
}
