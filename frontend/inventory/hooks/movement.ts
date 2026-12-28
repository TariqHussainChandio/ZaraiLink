// Inventory: React Query hooks for transfers, stock counts and goods kept for orders (D30 W4).
import { useQuery } from '@tanstack/react-query';
import {
  cancelCount,
  cancelTransfer,
  fetchDispatchSources,
  fetchReservations,
  fetchTransfer,
  fetchTransfers,
  postCount,
  receiveTransfer,
  saveCountLine,
  sendGoods,
  startCount,
} from '../services/inventoryService';
import type { ReceiveInput, TransferInput, TransferStatus } from '../types/inventory';
import { inventoryKeys } from './keys';
import { useInventoryMutation } from './mutation';

// Transfers of one status, newest first; `sent` is what is on the way.
export function useTransfers(status: TransferStatus) {
  return useQuery({ queryKey: inventoryKeys.transfers(status), queryFn: () => fetchTransfers(status) });
}

// One transfer with its lines.
export function useTransfer(transferId: string) {
  return useQuery({ queryKey: inventoryKeys.transfer(transferId), queryFn: () => fetchTransfer(transferId) });
}

// Goods kept for orders that have not left yet.
export function useReservations() {
  return useQuery({ queryKey: inventoryKeys.reservations(), queryFn: fetchReservations });
}

// The places an order could be sent from. What is in a place changes with every sale, so it is read afresh.
export function useDispatchSources(orderId: string) {
  return useQuery({
    queryKey: inventoryKeys.dispatchSources(orderId),
    queryFn: () => fetchDispatchSources(orderId),
    gcTime: 0,
  });
}

// Sends goods to another place, with the form entry's Idempotency-Key.
export function useSendGoods() {
  return useInventoryMutation(({ input, key }: { input: TransferInput; key: string }) => sendGoods(input, key));
}

// Records what arrived.
export function useReceiveGoods() {
  return useInventoryMutation((variables: { transferId: string; input: ReceiveInput }) =>
    receiveTransfer(variables.transferId, variables.input),
  );
}

// Calls back goods still on the way.
export function useCancelTransfer() {
  return useInventoryMutation(cancelTransfer);
}

// Starts the count of a place, or reopens the unfinished one. Nothing on screen elsewhere changes.
export function useStartCount() {
  return useInventoryMutation(startCount, { invalidate: false });
}

// Saves what was counted for one product; no stock changes until the count is posted.
export function useSaveCountLine() {
  return useInventoryMutation(
    (variables: { countId: string; productId: string; counted: number | null }) =>
      saveCountLine(variables.countId, variables.productId, variables.counted),
    { invalidate: false },
  );
}

// Writes the differences.
export function usePostCount() {
  return useInventoryMutation(postCount);
}

// Drops the count.
export function useCancelCount() {
  return useInventoryMutation(cancelCount, { invalidate: false });
}
