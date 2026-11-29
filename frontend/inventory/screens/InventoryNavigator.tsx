// Inventory: the inventory system's own navigator (tabs and stacks).
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { ChartColumn, Ellipsis, LayoutDashboard, Package, Warehouse } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { stackOptionsWithActions } from '../../navigation/stackHeader';
import { renderTabBar, tabOptions } from '../../navigation/tabOptions';
import { InventoryExitProvider } from '../components/InventoryExit';
import { InventoryGate } from '../components/InventoryGate';
import { InventoryShellHeader } from '../components/InventoryShellHeader';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import {
  INVENTORY_ROUTES,
  INVENTORY_TABS,
  type InventoryScreenProps,
  type InventoryStackParamList,
  type InventoryTabParamList,
} from '../types/navigation';
import { AlertSettingsScreen } from './AlertSettingsScreen';
import { AlertsScreen } from './AlertsScreen';
import { DashboardScreen } from './DashboardScreen';
import { LocationFormScreen } from './LocationFormScreen';
import { LocationListScreen } from './LocationListScreen';
import { MoreScreen } from './MoreScreen';
import { MovementsScreen } from './MovementsScreen';
import { OperationScreen } from './OperationScreen';
import { ProductDetailScreen } from './ProductDetailScreen';
import { ProductFormScreen } from './ProductFormScreen';
import { ProductListScreen } from './ProductListScreen';
import { PurchaseDetailScreen } from './PurchaseDetailScreen';
import { PurchaseFormScreen } from './PurchaseFormScreen';
import { PurchaseListScreen } from './PurchaseListScreen';
import { ReconciliationScreen } from './ReconciliationScreen';
import { ReportsScreen } from './ReportsScreen';
import { StockScreen } from './StockScreen';
import { SupplierFormScreen } from './SupplierFormScreen';
import { SupplierListScreen } from './SupplierListScreen';
import { SyncLogScreen } from './SyncLogScreen';
import { RoleScopeProvider } from '../../theme';

// The stack and tab navigators of the inventory system.
const Stack = createNativeStackNavigator<InventoryStackParamList>();
const Tab = createBottomTabNavigator<InventoryTabParamList>();

// Every inner screen draws the stack's app bar in the inventory variant (the dealer band and the system's name), so a
// dealer always knows they are in the separate system (SRDS §16). A tab's first screen draws the shell's own app bar.
const STACK_OPTIONS = stackOptionsWithActions({}, 'inventory');
// Each tab's first screen shows the inventory app bar.
const renderShellHeader = () => <InventoryShellHeader />;
const ROOT_OPTIONS: NativeStackNavigationOptions = { header: renderShellHeader };

// The routes that are the first screen of a tab.
type RootRoute =
  | typeof INVENTORY_ROUTES.Dashboard
  | typeof INVENTORY_ROUTES.Products
  | typeof INVENTORY_ROUTES.Stock
  | typeof INVENTORY_ROUTES.Reports
  | typeof INVENTORY_ROUTES.More;

/** The screens any tab can push: every stack holds them, so a link from the dashboard to a product, or from a
 * product to an operation, stays in the tab it started in and Back returns there. The titles are read from `t` when the
 * stack renders, in the language shown (D21). */
function sharedScreens(t: InventoryText) {
  return (
    <>
      <Stack.Screen name={INVENTORY_ROUTES.ProductDetail} component={ProductDetailScreen} options={{ title: t('navigator.product') }} />
      <Stack.Screen
        name={INVENTORY_ROUTES.ProductForm}
        component={ProductFormScreen}
        options={({ route }) => ({ title: route.params?.productId ? t('navigator.editProduct') : t('navigator.newProduct') })}
      />
      <Stack.Screen
        name={INVENTORY_ROUTES.Operation}
        component={OperationScreen}
        options={({ route }) => ({ title: t(`operation.titles.${route.params.operation}`) })}
      />
      <Stack.Screen name={INVENTORY_ROUTES.Alerts} component={AlertsScreen} options={{ title: t('navigator.alerts') }} />
      <Stack.Screen name={INVENTORY_ROUTES.Movements} component={MovementsScreen} options={{ title: t('navigator.activity') }} />
      <Stack.Screen name={INVENTORY_ROUTES.Suppliers} component={SupplierListScreen} options={{ title: t('navigator.suppliers') }} />
      <Stack.Screen
        name={INVENTORY_ROUTES.SupplierForm}
        component={SupplierFormScreen}
        options={({ route }) => ({ title: route.params?.supplierId ? t('navigator.editSupplier') : t('navigator.newSupplier') })}
      />
      <Stack.Screen name={INVENTORY_ROUTES.Purchases} component={PurchaseListScreen} options={{ title: t('navigator.purchases') }} />
      <Stack.Screen
        name={INVENTORY_ROUTES.PurchaseForm}
        component={PurchaseFormScreen}
        options={({ route }) => ({ title: route.params?.purchaseId ? t('navigator.editPurchase') : t('navigator.newPurchase') })}
      />
      <Stack.Screen name={INVENTORY_ROUTES.PurchaseDetail} component={PurchaseDetailScreen} options={{ title: t('navigator.purchase') }} />
      <Stack.Screen name={INVENTORY_ROUTES.Locations} component={LocationListScreen} options={{ title: t('navigator.locations') }} />
      <Stack.Screen
        name={INVENTORY_ROUTES.LocationForm}
        component={LocationFormScreen}
        options={({ route }) => ({ title: route.params?.locationId ? t('navigator.editLocation') : t('navigator.newLocation') })}
      />
      <Stack.Screen name={INVENTORY_ROUTES.AlertSettings} component={AlertSettingsScreen} options={{ title: t('navigator.alertSettings') }} />
      <Stack.Screen name={INVENTORY_ROUTES.SyncLog} component={SyncLogScreen} options={{ title: t('navigator.sync') }} />
      <Stack.Screen
        name={INVENTORY_ROUTES.Reconciliation}
        component={ReconciliationScreen}
        options={{ title: t('navigator.reconciliation') }}
      />
    </>
  );
}

// Builds a stack for one tab: its first screen plus the shared screens.
function tabStack<R extends RootRoute>(root: R, component: React.ComponentType<InventoryScreenProps<R>>) {
  // The stack component of this tab.
  function TabStack() {
    const t = useInventoryText();
    return (
      <Stack.Navigator screenOptions={STACK_OPTIONS} initialRouteName={root}>
        <Stack.Screen name={root} component={component} options={ROOT_OPTIONS} />
        {sharedScreens(t)}
      </Stack.Navigator>
    );
  }
  return TabStack;
}

// One stack per tab.
const DashboardStack = tabStack(INVENTORY_ROUTES.Dashboard, DashboardScreen);
const ProductsStack = tabStack(INVENTORY_ROUTES.Products, ProductListScreen);
const StockStack = tabStack(INVENTORY_ROUTES.Stock, StockScreen);
const ReportsStack = tabStack(INVENTORY_ROUTES.Reports, ReportsScreen);
const MoreStack = tabStack(INVENTORY_ROUTES.More, MoreScreen);


/**
 * The dealer's Inventory Management System (Plan B, SRDS §15–§18): a separate app inside ZaraiLink with its own tabs,
 * app bar and navigation. The root stack mounts it full-screen for approved dealers only (BR-03/04), and InventoryGate
 * refuses anyone else who reaches it. Leaving it ("Back to ZaraiLink", or system back from a tab's first screen)
 * returns to where the dealer opened it.
 */
export function InventoryNavigator({ navigation }: { navigation: { goBack: () => void } }) {
  const t = useInventoryText();
  // Tab bar label and icon of each tab, in the language shown (D21).
  const tabs = useMemo(
    () => ({
      dashboard: tabOptions(t('navigator.tabs.dashboard'), LayoutDashboard),
      products: tabOptions(t('navigator.tabs.products'), Package),
      stock: tabOptions(t('navigator.tabs.stock'), Warehouse),
      reports: tabOptions(t('navigator.tabs.reports'), ChartColumn),
      more: tabOptions(t('navigator.tabs.more'), Ellipsis),
    }),
    [t],
  );
  return (
    // D20: the whole inventory system is drawn in the brand's second colour, earth brown: bars, tabs, buttons and chips.
    <RoleScopeProvider scope="inventory">
      <InventoryGate onExit={navigation.goBack}>
        <InventoryExitProvider onExit={navigation.goBack}>
          <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }} backBehavior="none">
            <Tab.Screen name={INVENTORY_TABS.Dashboard} component={DashboardStack} options={tabs.dashboard} />
            <Tab.Screen name={INVENTORY_TABS.Products} component={ProductsStack} options={tabs.products} />
            <Tab.Screen name={INVENTORY_TABS.Stock} component={StockStack} options={tabs.stock} />
            <Tab.Screen name={INVENTORY_TABS.Reports} component={ReportsStack} options={tabs.reports} />
            <Tab.Screen name={INVENTORY_TABS.More} component={MoreStack} options={tabs.more} />
          </Tab.Navigator>
        </InventoryExitProvider>
      </InventoryGate>
    </RoleScopeProvider>
  );
}
