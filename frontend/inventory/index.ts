// The public entry point of the dealer Inventory Management System app (Plan B, B4). Other modules reach it only
// through here: the root stack mounts `InventoryNavigator` as the full-screen 'InventorySystem' route for dealers.
export { InventoryNavigator } from './screens/InventoryNavigator';
// D20: the dealer's bell and notification list carry the inventory system's stock alerts beside marketplace notifications.
export { useStockAlerts } from './hooks/inventory';
// D30 W4: the orders screen asks a dealer which place an order leaves from.
export { DispatchFrom } from './components/DispatchFrom';
