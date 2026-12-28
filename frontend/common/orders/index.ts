// Public entry point of frontend/common/orders (A1, docs/plan.md §1 rule 4): other modules import only what is
// listed here: what the other modules use, nothing more.
export { connectCartSync } from './cartSync';
export { AfterSaleSection } from './components/AfterSaleSection';
export { DeliveryCard } from './components/DeliveryCard';
export { OrderCard } from './components/OrderCard';
export {
  useOrderDetail,
  useOrderPaymentContext,
  useOrders,
} from './hooks/orders';
export { orderNeedsPayment } from './needsPayment';
export { orderNumberLabel } from './utils/orderNumber';
export type { OrderStatus, OrderWithItems } from './types/orders';
