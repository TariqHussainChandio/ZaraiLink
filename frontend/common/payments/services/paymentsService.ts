// Payment API calls: start, read and settle payments.
import { apiFetch } from '../../../services/api/client';
import {
  idempotencyKeyFor,
  releaseIdempotencyKey,
} from '../../../services/api/idempotency';
import type {
  GatewayChallenge,
  GatewayStartBody,
  Payment,
  PaymentMethod,
  PaymentTransaction,
} from '../types/payments';

/**
 * No `amount`/`buyerId` params — the backend always prices the payment from the order's own
 * `total` (server-authoritative), never from anything the client sends, and derives the buyer
 * from the session token. This closes a real gap the original implementation had: it trusted a
 * client-supplied `amount` outright.
 */
export async function initiatePayment(
  orderId: string,
  method: PaymentMethod,
): Promise<Payment> {
  const body = { order_id: orderId, method };
  const payment = await apiFetch<Payment>('/api/v1/payments', {
    method: 'POST',
    body,
    idempotencyKey: idempotencyKeyFor('initiate-payment', body),
  });
  releaseIdempotencyKey('initiate-payment', body);
  return payment;
}

// The payment methods the server offers right now (cash on delivery always; the gateway methods only when it is on).
export async function fetchPaymentMethods(): Promise<PaymentMethod[]> {
  const { methods } = await apiFetch<{ methods: PaymentMethod[] }>(
    '/api/v1/payments/methods',
  );
  return methods;
}

// Fetches one payment.
export async function fetchPaymentById(paymentId: string): Promise<Payment> {
  return apiFetch(`/api/v1/payments/${paymentId}`);
}

// Fetches the payment of an order, or null.
export async function fetchPaymentByOrderId(
  orderId: string,
): Promise<Payment | null> {
  return apiFetch(`/api/v1/payments/by-order/${orderId}`);
}

// Fetches the transaction events of a payment.
export async function fetchPaymentTransactions(
  paymentId: string,
): Promise<PaymentTransaction[]> {
  return apiFetch(`/api/v1/payments/${paymentId}/transactions`);
}

/** Seller-only, enforced server-side. */
export async function markPaymentReceived(paymentId: string): Promise<Payment> {
  return apiFetch(`/api/v1/payments/${paymentId}/received`, {
    method: 'PATCH',
  });
}

/**
 * Seller-only. No `actorId` param. The order-transition side-effect (auto-moving a
 * pending/confirmed order to `payment_failed`) now happens server-side, in the same request.
 */
export async function markPaymentFailed(
  paymentId: string,
  reason: string | null,
): Promise<Payment> {
  return apiFetch(`/api/v1/payments/${paymentId}/failed`, {
    method: 'PATCH',
    body: { reason },
  });
}

/** Gateway step 1 (JazzCash, Easypaisa, card): the wallet number or card. The API validates it, keeps only the last four
 * digits (BR-14) and sends the one-time code. */
export async function startGatewayPayment(
  paymentId: string,
  body: GatewayStartBody,
): Promise<GatewayChallenge> {
  return apiFetch(`/api/v1/payments/${paymentId}/sandbox/start`, {
    method: 'POST',
    body,
  });
}

/** Gateway step 2: the one-time code. The payment then reads successful, failed, or still processing. */
export async function confirmGatewayPayment(
  paymentId: string,
  otp: string,
): Promise<Payment> {
  return apiFetch(`/api/v1/payments/${paymentId}/sandbox/confirm`, {
    method: 'POST',
    body: { otp },
  });
}

/** Asks the gateway again about a payment that had not been answered. */
export async function checkGatewayPayment(paymentId: string): Promise<Payment> {
  return apiFetch(`/api/v1/payments/${paymentId}/sandbox/check`, {
    method: 'POST',
  });
}
