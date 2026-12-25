// Payment types: status, method, payment and transaction.
// The states a payment can be in.
export type PaymentStatus =
  'pending' | 'processing' | 'successful' | 'failed' | 'cancelled' | 'refunded';

// How a buyer can pay. Cash on delivery is recorded by the seller (`provider` 'manual'); the other three go through the
// payment gateway (`provider` 'sandbox': a simulator that moves no money, BR-11), which settles them itself.
export type PaymentMethod = 'cod' | 'jazzcash' | 'easypaisa' | 'card';

/** The gateway's methods: a payment with one of these is started by the buyer and settled by the gateway. */
export const GATEWAY_METHODS: readonly PaymentMethod[] = [
  'jazzcash',
  'easypaisa',
  'card',
];

/** True for a payment the gateway settles (the seller never decides it). */
export function isGatewayPayment(payment: { provider: string }): boolean {
  return payment.provider === 'sandbox';
}

/** What the buyer enters for the gateway's first step: a wallet number, or the card. Sent once, never kept (BR-14). */
export interface GatewayStartBody {
  mobile?: string;
  card_number?: string;
  expiry?: string;
  cvc?: string;
}

/** The gateway's answer to the first step: the payment (now processing), where the code went and the code hint. */
export interface GatewayChallenge {
  payment: Payment;
  sent_to: string;
  otp_hint: string;
}

// One payment for an order.
export interface Payment {
  id: string;
  order_id: string;
  buyer_id: string;
  amount: number;
  currency: string;
  method: string;
  provider: string;
  provider_transaction_ref: string | null;
  status: PaymentStatus;
  created_at: string;
  updated_at: string;
}

// One event in a payment's history.
export interface PaymentTransaction {
  id: string;
  payment_id: string;
  event_type: string;
  payload: Record<string, unknown> | null;
  created_at: string;
}
