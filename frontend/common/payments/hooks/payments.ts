// Payment hooks: load payments and start one.
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  checkGatewayPayment,
  confirmGatewayPayment,
  fetchPaymentById,
  fetchPaymentMethods,
  fetchPaymentTransactions,
  initiatePayment,
  markPaymentFailed,
  markPaymentReceived,
  startGatewayPayment,
} from '../services/paymentsService';
import type { GatewayStartBody, PaymentMethod } from '../types/payments';
import { queryKeys } from '../../../hooks/keys';
import { useInvalidateOrders } from '../../../hooks/invalidation';

/** A payment by id. The seller or the gateway changes its status, so it is always refetched when a screen shows it;
 * `pollWhileProcessing` also asks again every few seconds while a gateway payment waits for its answer. */
export function usePayment(paymentId: string, pollWhileProcessing = false) {
  return useQuery({
    queryKey: queryKeys.payments.byId(paymentId),
    queryFn: () => fetchPaymentById(paymentId),
    staleTime: 0,
    refetchInterval: query =>
      pollWhileProcessing &&
      query.state.data?.provider === 'sandbox' &&
      query.state.data.status === 'processing'
        ? PROCESSING_POLL_MS
        : false,
  });
}

// How often a processing gateway payment is asked about again.
const PROCESSING_POLL_MS = 4000;

const COD_ONLY: PaymentMethod[] = ['cod'];

/** The methods the buyer can pick. The server decides: a server without the gateway (or an older one that has no such
 * route) answers with, or falls back to, cash on delivery only, so the app never offers a method it would refuse. */
export function usePaymentMethods(): PaymentMethod[] {
  const query = useQuery({
    queryKey: queryKeys.payments.methods,
    queryFn: fetchPaymentMethods,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return query.data ?? COD_ONLY;
}

/** The events of a payment (started, captured, declined, refunded...), newest first: the receipt's timeline and reason. */
export function usePaymentTransactions(paymentId: string) {
  return useQuery({
    queryKey: queryKeys.payments.transactions(paymentId),
    queryFn: () => fetchPaymentTransactions(paymentId),
    staleTime: 0,
  });
}

/** Gateway step 1: the wallet number or card. */
export function useStartGatewayPayment() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({
      paymentId,
      body,
    }: {
      paymentId: string;
      body: GatewayStartBody;
    }) => startGatewayPayment(paymentId, body),
    onSuccess: invalidate,
  });
}

/** Gateway step 2: the one-time code. */
export function useConfirmGatewayPayment() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ paymentId, otp }: { paymentId: string; otp: string }) =>
      confirmGatewayPayment(paymentId, otp),
    onSuccess: invalidate,
  });
}

/** Asks the gateway again about a payment that has not been answered. */
export function useCheckGatewayPayment() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (paymentId: string) => checkGatewayPayment(paymentId),
    onSuccess: invalidate,
  });
}

// Starts a payment for an order, then refreshes the orders.
export function useInitiatePayment() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({
      orderId,
      method,
    }: {
      orderId: string;
      method: PaymentMethod;
    }) => initiatePayment(orderId, method),
    onSuccess: invalidate,
  });
}

/** The seller's decision on a payment: received, or failed. A failure can carry the reason the buyer is told (the API
 * accepts it for `failed` only). */
export function useResolvePayment() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({
      paymentId,
      action,
      reason,
    }: {
      paymentId: string;
      action: 'received' | 'failed';
      reason?: string;
    }) =>
      action === 'received'
        ? markPaymentReceived(paymentId)
        : markPaymentFailed(paymentId, reason || null),
    onSuccess: invalidate,
  });
}
