// Inventory: API calls of the dealer inventory system (/api/v1/inventory).
import { apiFetch } from '../../services/api/client';
import type { RetryResult } from '../../services/api/generated';
import type {
  AdjustmentInput,
  AlertSettings,
  AlertSettingsInput,
  Dashboard,
  ExportInput,
  ExportResult,
  InventoryLocation,
  InventorySupplier,
  ListingOption,
  LocationInput,
  LocationUpdateInput,
  Movement,
  MovementFilters,
  PeriodReportName,
  PeriodReports,
  ProductInput,
  ProductUpdateInput,
  ProductView,
  Purchase,
  PurchaseInput,
  PurchaseStatus,
  PurchaseUpdateInput,
  ReconciliationReport,
  ReportRange,
  Scope,
  StockAlert,
  StockInInput,
  StockLevel,
  StockOutInput,
  SupplierInput,
  SupplierUpdateInput,
  SyncLogEntry,
  TransferInput,
  CountPosted,
  DispatchSource,
  ReceiveInput,
  Reservation,
  StockCount,
  Transfer,
  TransferStatus,
  Lot,
  ReceiptInput,
  SupplierReturnInput,
} from '../types/inventory';

// Every call of the dealer Inventory Management System (backend/app/inventory, /api/v1/inventory). Approved dealers
// only (BR-03/04): the backend refuses anyone else and row-level security keeps each dealer to their own rows. Lists
// return the first page (the API's cap of 100 rows).

// Base path of the inventory API.
const BASE = '/api/v1/inventory';

/**
 * A stock write that must happen once (B2 verification F8): the API takes an optional `Idempotency-Key` on Stock In,
 * Stock Out, Adjustment, Transfer and purchase create; a replayed key returns the first answer without writing, and the
 * same key with a different body is refused (`idempotency_key_reused`). The key belongs to the open form entry
 * (hooks/entryKey.ts), not to its fields: a dealer whose response was lost and who then edits the note before pressing
 * Save again still sends the first key, so the stock is never recorded twice (B4 verification F2).
 */
function postOnce<T>(path: string, body: object, key: string): Promise<T> {
  return apiFetch<T>(path, { method: 'POST', body, idempotencyKey: key });
}

// ---- dashboard

// GET the dashboard.
export function fetchDashboard(scope: Scope = {}): Promise<Dashboard> {
  return apiFetch(`${BASE}/dashboard`, { query: { location_id: scope.locationId, unit: scope.unit } });
}

// ---- products

// GET the products (inactive ones too when asked).
export function fetchProducts(includeInactive = false): Promise<ProductView[]> {
  return apiFetch(`${BASE}/products`, { query: { include_inactive: includeInactive || undefined } });
}

// GET one product.
export function fetchProduct(productId: string): Promise<ProductView> {
  return apiFetch(`${BASE}/products/${encodeURIComponent(productId)}`);
}

// POST a new product.
export function createProduct(input: ProductInput): Promise<ProductView> {
  return apiFetch(`${BASE}/products`, { method: 'POST', body: input });
}

// PATCH a product.
export function updateProduct(productId: string, input: ProductUpdateInput): Promise<ProductView> {
  return apiFetch(`${BASE}/products/${encodeURIComponent(productId)}`, { method: 'PATCH', body: input });
}

// DELETE a product.
export function removeProduct(productId: string): Promise<void> {
  return apiFetch(`${BASE}/products/${encodeURIComponent(productId)}`, { method: 'DELETE' });
}

/** Links a product to one of the dealer's marketplace listings: a dispatch of that listing then takes this stock (D8). */
export function linkListing(productId: string, listingId: string): Promise<ProductView> {
  return apiFetch(`${BASE}/products/${encodeURIComponent(productId)}/listings`, {
    method: 'POST',
    body: { listing_id: listingId },
  });
}

// DELETE the link between a product and a listing.
export function unlinkListing(productId: string, listingId: string): Promise<void> {
  return apiFetch(
    `${BASE}/products/${encodeURIComponent(productId)}/listings/${encodeURIComponent(listingId)}`,
    { method: 'DELETE' },
  );
}

/** The dealer's own marketplace listings, the choices for a product link. */
export function fetchListingOptions(): Promise<ListingOption[]> {
  return apiFetch('/api/v1/dealer/inventory/listings');
}

// ---- stock and locations

// GET stock levels, optionally by location or product.
export function fetchStock(filters: { locationId?: string; productId?: string }): Promise<StockLevel[]> {
  return apiFetch(`${BASE}/stock`, { query: { location_id: filters.locationId, product_id: filters.productId } });
}

// ---- goods between places (D30 W4)

// GET transfers of one status, newest first.
export function fetchTransfers(status: TransferStatus): Promise<Transfer[]> {
  return apiFetch(`${BASE}/transfers`, { query: { status } });
}

// GET one transfer.
export function fetchTransfer(transferId: string): Promise<Transfer> {
  return apiFetch(`${BASE}/transfers/${encodeURIComponent(transferId)}`);
}

// POST goods sent to another place, with its Idempotency-Key.
export function sendGoods(input: TransferInput, key: string): Promise<Transfer> {
  return postOnce(`${BASE}/transfers`, input, key);
}

// POST what arrived.
export function receiveTransfer(transferId: string, input: ReceiveInput): Promise<Transfer> {
  return apiFetch(`${BASE}/transfers/${encodeURIComponent(transferId)}/receive`, { method: 'POST', body: input });
}

// POST the goods back where they came from.
export function cancelTransfer(transferId: string): Promise<Transfer> {
  return apiFetch(`${BASE}/transfers/${encodeURIComponent(transferId)}/cancel`, { method: 'POST' });
}

// ---- counting

// POST the start of a place's count; the open one is returned if there is one.
export function startCount(locationId: string): Promise<StockCount> {
  return apiFetch(`${BASE}/counts`, { method: 'POST', body: { location_id: locationId } });
}

// PUT what was counted for one product.
export function saveCountLine(countId: string, productId: string, counted: number | null): Promise<StockCount> {
  return apiFetch(`${BASE}/counts/${encodeURIComponent(countId)}/lines/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    body: { counted },
  });
}

// POST the differences to stock.
export function postCount(countId: string): Promise<CountPosted> {
  return apiFetch(`${BASE}/counts/${encodeURIComponent(countId)}/post`, { method: 'POST' });
}

// POST the end of a count that changes nothing.
export function cancelCount(countId: string): Promise<void> {
  return apiFetch(`${BASE}/counts/${encodeURIComponent(countId)}/cancel`, { method: 'POST' });
}

// ---- goods kept for orders

// GET what accepted orders keep aside.
export function fetchReservations(): Promise<Reservation[]> {
  return apiFetch(`${BASE}/reservations`);
}

// GET the places an order could be sent from.
export function fetchDispatchSources(orderId: string): Promise<DispatchSource[]> {
  return apiFetch(`${BASE}/orders/${encodeURIComponent(orderId)}/sources`);
}

// GET the locations.
export function fetchLocations(): Promise<InventoryLocation[]> {
  return apiFetch(`${BASE}/locations`);
}

// POST a new location.
export function createLocation(input: LocationInput): Promise<InventoryLocation> {
  return apiFetch(`${BASE}/locations`, { method: 'POST', body: input });
}

// PUT a product's minimum at one place; null goes back to the product's reorder level.
export function setMinimum(productId: string, locationId: string, minimum: number | null): Promise<ProductView> {
  const path = `${BASE}/products/${encodeURIComponent(productId)}/minimums/${encodeURIComponent(locationId)}`;
  return apiFetch(path, { method: 'PUT', body: { min_quantity: minimum } });
}

// PATCH a location.
export function updateLocation(locationId: string, input: LocationUpdateInput): Promise<InventoryLocation> {
  return apiFetch(`${BASE}/locations/${encodeURIComponent(locationId)}`, { method: 'PATCH', body: input });
}

/** A location with stock or history is deactivated rather than deleted; the default one is refused. */
export function removeLocation(locationId: string): Promise<void> {
  return apiFetch(`${BASE}/locations/${encodeURIComponent(locationId)}`, { method: 'DELETE' });
}

// ---- movements (the ledger)

// GET the movement history with the given filters.
export function fetchMovements(filters: MovementFilters = {}): Promise<Movement[]> {
  // `source` repeats once per value (FastAPI list query); apiFetch's query sets one value per name, so the repeated
  // part goes on the path and the rest through `query`.
  const sources = (filters.sources ?? []).map(source => `source=${encodeURIComponent(source)}`).join('&');
  return apiFetch(`${BASE}/movements${sources ? `?${sources}` : ''}`, {
    query: {
      product_id: filters.productId,
      location_id: filters.locationId,
      direction: filters.direction,
      from: filters.from,
      to: filters.to,
    },
  });
}

// POST a Stock In, with its Idempotency-Key.
export function postStockIn(input: StockInInput, key: string): Promise<Movement> {
  return postOnce(`${BASE}/movements/stock-in`, input, key);
}

// POST a Stock Out, with its Idempotency-Key.
export function postStockOut(input: StockOutInput, key: string): Promise<Movement> {
  return postOnce(`${BASE}/movements/stock-out`, input, key);
}

// POST an adjustment, with its Idempotency-Key.
export function postAdjustment(input: AdjustmentInput, key: string): Promise<Movement> {
  return postOnce(`${BASE}/movements/adjustment`, input, key);
}

/** Writes the opposite of one of the dealer's recent entries (D30). The server refuses a second undo of the same one. */
export function postUndo(movementId: string): Promise<Movement> {
  return apiFetch(`${BASE}/movements/${encodeURIComponent(movementId)}/undo`, { method: 'POST' });
}

// ---- suppliers and purchases

// GET the suppliers.
export function fetchSuppliers(): Promise<InventorySupplier[]> {
  return apiFetch(`${BASE}/suppliers`, { query: { include_inactive: true } });
}

// POST a new supplier.
export function createSupplier(input: SupplierInput): Promise<InventorySupplier> {
  return apiFetch(`${BASE}/suppliers`, { method: 'POST', body: input });
}

// PATCH a supplier.
export function updateSupplier(supplierId: string, input: SupplierUpdateInput): Promise<InventorySupplier> {
  return apiFetch(`${BASE}/suppliers/${encodeURIComponent(supplierId)}`, { method: 'PATCH', body: input });
}

// DELETE a supplier.
export function removeSupplier(supplierId: string): Promise<void> {
  return apiFetch(`${BASE}/suppliers/${encodeURIComponent(supplierId)}`, { method: 'DELETE' });
}

// GET the purchases, optionally by status.
export function fetchPurchases(status?: PurchaseStatus): Promise<Purchase[]> {
  return apiFetch(`${BASE}/purchases`, { query: { status } });
}

// GET one purchase.
export function fetchPurchase(purchaseId: string): Promise<Purchase> {
  return apiFetch(`${BASE}/purchases/${encodeURIComponent(purchaseId)}`);
}

// POST a new draft purchase, with its Idempotency-Key.
export function createPurchase(input: PurchaseInput, key: string): Promise<Purchase> {
  return postOnce(`${BASE}/purchases`, input, key);
}

/** Edits a draft; `items`, when sent, replaces every line. A received or cancelled purchase is refused (409). */
export function updatePurchase(purchaseId: string, input: PurchaseUpdateInput): Promise<Purchase> {
  return apiFetch(`${BASE}/purchases/${encodeURIComponent(purchaseId)}`, { method: 'PATCH', body: input });
}

// POST what arrived of a purchase, line by line, with its Idempotency-Key: each line is one PURCHASE movement, all in
// one transaction.
export function receivePurchaseLines(purchaseId: string, input: ReceiptInput, key: string): Promise<Purchase> {
  return postOnce(`${BASE}/purchases/${encodeURIComponent(purchaseId)}/receive`, input, key);
}

// POST that no more of a part-received purchase is coming.
export function closePurchase(purchaseId: string): Promise<Purchase> {
  return apiFetch(`${BASE}/purchases/${encodeURIComponent(purchaseId)}/close`, { method: 'POST' });
}

// POST goods going back to the supplier, with its Idempotency-Key.
export function returnToSupplier(purchaseId: string, input: SupplierReturnInput, key: string): Promise<Purchase> {
  return postOnce(`${BASE}/purchases/${encodeURIComponent(purchaseId)}/returns`, input, key);
}

// ---- lots

// GET the dated lots expiring within the days given, expired ones included.
export function fetchLots(withinDays: number): Promise<Lot[]> {
  return apiFetch(`${BASE}/batches`, { query: { within_days: withinDays } });
}

// POST that an expired lot leaves a place.
export async function removeExpiredLot(batchId: string, locationId: string): Promise<void> {
  await apiFetch(`${BASE}/batches/${encodeURIComponent(batchId)}/remove`, {
    method: 'POST',
    body: { location_id: locationId },
  });
}

// POST to cancel a draft purchase.
export function cancelPurchase(purchaseId: string): Promise<Purchase> {
  return apiFetch(`${BASE}/purchases/${encodeURIComponent(purchaseId)}/cancel`, { method: 'POST' });
}

// ---- alerts and sync

// GET the stock alerts.
export function fetchAlerts(locationId?: string): Promise<StockAlert[]> {
  return apiFetch(`${BASE}/alerts`, { query: { location_id: locationId } });
}

// GET the alert settings.
export function fetchAlertSettings(): Promise<AlertSettings> {
  return apiFetch(`${BASE}/alerts/settings`);
}

// PUT the alert settings.
export function saveAlertSettings(input: AlertSettingsInput): Promise<AlertSettings> {
  return apiFetch(`${BASE}/alerts/settings`, { method: 'PUT', body: input });
}

/** What happened each time a marketplace dispatch reached the dealer's inventory (B3), newest first. */
export function fetchSyncLog(): Promise<SyncLogEntry[]> {
  return apiFetch(`${BASE}/sync/log`);
}

/** Re-runs the dealer's failed sync entries; the backend reports how many were applied this time. */
export function retrySync(): Promise<RetryResult> {
  return apiFetch(`${BASE}/sync/retry`, { method: 'POST' });
}

// ---- reports and exports (B5)

/** One period report over inclusive Pakistan days (the API allows at most 366). */
export function fetchReport<R extends PeriodReportName>(
  report: R,
  range: ReportRange,
  scope: Scope = {},
): Promise<PeriodReports[R]> {
  return apiFetch(`${BASE}/reports/${report}`, {
    query: { from: range.from, to: range.to, location_id: scope.locationId, unit: scope.unit },
  });
}

/** SRDS §25 over the whole ledger, each product named, the ones that do not add up first. */
export function fetchReconciliationReport(): Promise<ReconciliationReport> {
  return apiFetch(`${BASE}/reports/reconciliation`);
}

/** Writes the report as a CSV to the dealer's private exports folder and returns a short-lived signed link to it. */
export function createExport(input: ExportInput): Promise<ExportResult> {
  return apiFetch(`${BASE}/exports`, { method: 'POST', body: input });
}
