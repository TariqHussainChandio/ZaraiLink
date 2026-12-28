// Inventory: React Query hooks for lots, part receipts and supplier returns (D30 W5).
import { useQuery } from '@tanstack/react-query';
import {
  closePurchase,
  fetchLots,
  receivePurchaseLines,
  removeExpiredLot,
  returnToSupplier,
} from '../services/inventoryService';
import type { ReceiptInput, SupplierReturnInput } from '../types/inventory';
import { inventoryKeys } from './keys';
import { useInventoryMutation } from './mutation';

// The dated lots expiring within the days given, soonest first.
export function useLots(withinDays: number) {
  return useQuery({ queryKey: inventoryKeys.lots(withinDays), queryFn: () => fetchLots(withinDays) });
}

// Takes an expired lot out of a place.
export function useRemoveExpired() {
  return useInventoryMutation((variables: { batchId: string; locationId: string }) =>
    removeExpiredLot(variables.batchId, variables.locationId),
  );
}

// Records part of a purchase arriving, with the form entry's Idempotency-Key.
export function useReceiveLines(purchaseId: string) {
  return useInventoryMutation(({ input, key }: { input: ReceiptInput; key: string }) =>
    receivePurchaseLines(purchaseId, input, key),
  );
}

// Ends a part-received purchase.
export function useClosePurchase() {
  return useInventoryMutation(closePurchase);
}

// Sends goods back to the supplier, with the form entry's Idempotency-Key.
export function useReturnToSupplier(purchaseId: string) {
  return useInventoryMutation(({ input, key }: { input: SupplierReturnInput; key: string }) =>
    returnToSupplier(purchaseId, input, key),
  );
}
