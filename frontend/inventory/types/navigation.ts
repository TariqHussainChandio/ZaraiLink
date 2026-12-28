// Inventory: route names, tabs and screen prop types of the inventory navigator.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { StockOperation } from './inventory';

/** The inventory system's tabs (SRDS §16): its own navigation, apart from the marketplace's. */
export const INVENTORY_TABS = {
  Dashboard: 'InventoryDashboardTab',
  Stock: 'InventoryStockTab',
  History: 'InventoryHistoryTab',
  More: 'InventoryMoreTab',
} as const;

/** Every inventory screen. Each tab's stack starts at its own root and can push any of the others, so they share one
 * param list (as the admin's stacks do). */
export const INVENTORY_ROUTES = {
  Dashboard: 'InventoryDashboard',
  Overview: 'InventoryOverview',
  Stock: 'InventoryStock',
  Reports: 'InventoryReports',
  More: 'InventoryMore',
  ProductDetail: 'InventoryProductDetail',
  ProductForm: 'InventoryProductForm',
  Operation: 'InventoryOperation',
  Alerts: 'InventoryAlerts',
  Movements: 'InventoryMovements',
  Suppliers: 'InventorySuppliers',
  SupplierForm: 'InventorySupplierForm',
  Purchases: 'InventoryPurchases',
  PurchaseForm: 'InventoryPurchaseForm',
  PurchaseDetail: 'InventoryPurchaseDetail',
  Locations: 'InventoryLocations',
  LocationForm: 'InventoryLocationForm',
  LocationDetail: 'InventoryLocationDetail',
  StockGrid: 'InventoryStockGrid',
  Send: 'InventorySend',
  OnTheWay: 'InventoryOnTheWay',
  Receive: 'InventoryReceive',
  Count: 'InventoryCount',
  Expiring: 'InventoryExpiring',
  ReceivePurchase: 'InventoryReceivePurchase',
  ReturnGoods: 'InventoryReturnGoods',
  AlertSettings: 'InventoryAlertSettings',
  SyncLog: 'InventorySyncLog',
  Reconciliation: 'InventoryReconciliation',
} as const;

// The params each inventory screen takes.
export type InventoryStackParamList = {
  [INVENTORY_ROUTES.Dashboard]: undefined;
  [INVENTORY_ROUTES.Overview]: undefined;
  [INVENTORY_ROUTES.Stock]: undefined;
  [INVENTORY_ROUTES.Reports]: undefined;
  [INVENTORY_ROUTES.More]: undefined;
  [INVENTORY_ROUTES.ProductDetail]: { productId: string };
  [INVENTORY_ROUTES.ProductForm]: { productId?: string };
  [INVENTORY_ROUTES.Operation]: {
    operation: StockOperation;
    productId?: string;
    fromLocationId?: string;
    toLocationId?: string;
  };
  [INVENTORY_ROUTES.Alerts]: undefined;
  [INVENTORY_ROUTES.Movements]: { productId?: string; locationId?: string } | undefined;
  [INVENTORY_ROUTES.LocationDetail]: { locationId: string };
  [INVENTORY_ROUTES.StockGrid]: undefined;
  [INVENTORY_ROUTES.Send]: { productId?: string; fromLocationId?: string; toLocationId?: string } | undefined;
  [INVENTORY_ROUTES.OnTheWay]: undefined;
  [INVENTORY_ROUTES.Receive]: { transferId: string };
  [INVENTORY_ROUTES.Count]: { locationId?: string } | undefined;
  [INVENTORY_ROUTES.Expiring]: undefined;
  [INVENTORY_ROUTES.ReceivePurchase]: { purchaseId: string };
  [INVENTORY_ROUTES.ReturnGoods]: { purchaseId: string };
  [INVENTORY_ROUTES.Suppliers]: undefined;
  [INVENTORY_ROUTES.SupplierForm]: { supplierId?: string };
  [INVENTORY_ROUTES.Purchases]: undefined;
  [INVENTORY_ROUTES.PurchaseForm]: { purchaseId?: string } | undefined;
  [INVENTORY_ROUTES.PurchaseDetail]: { purchaseId: string };
  [INVENTORY_ROUTES.Locations]: undefined;
  [INVENTORY_ROUTES.LocationForm]: { locationId?: string };
  [INVENTORY_ROUTES.AlertSettings]: undefined;
  [INVENTORY_ROUTES.SyncLog]: undefined;
  [INVENTORY_ROUTES.Reconciliation]: undefined;
};

// The params of each tab.
export type InventoryTabParamList = {
  [INVENTORY_TABS.Dashboard]: undefined;
  [INVENTORY_TABS.Stock]: undefined;
  [INVENTORY_TABS.History]: undefined;
  [INVENTORY_TABS.More]: undefined;
};

// Props type of an inventory screen, by route name.
export type InventoryScreenProps<RouteName extends keyof InventoryStackParamList> = NativeStackScreenProps<
  InventoryStackParamList,
  RouteName
>;
