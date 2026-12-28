// Order wording: what each status means to the buyer or the seller. The sentences live in the orders i18n files
// (`nextStep.<viewer>.<status>`); this picks the right one for the viewer.
import type { OrdersText } from '../i18n/translations';
import type { OrderStatus } from '../types/orders';

// Who is looking at the order.
export type OrderViewer = 'buyer' | 'seller' | 'other';

// The names of both sides, used in the sentences.
interface Names {
  /** The other side as this viewer sees them: the seller for a buyer, the buyer for a seller. */
  buyer: string;
  seller: string;
}

/** The order's status and what happens next, in a sentence, for whoever is looking (D15, "Order"): a badge says where the
 * order is, this says what is waiting and on whom. ZaraiLink tracks no delivery (BR-10), so after dispatch the sentence is
 * about the two people settling it, not about a courier. A viewer who is neither side (an administrator) gets the facts.
 * `t` is the orders translate function, passed in so the sentence is built at render time in the current language. */
export function orderNextStep(
  t: OrdersText,
  status: OrderStatus,
  viewer: OrderViewer,
  { buyer, seller }: Names,
  dealer: boolean,
  received = false,
): string {
  // A dealer's stock falls at dispatch (contract "Order dispatched event"), so only a dealer is told so.
  let step: string = viewer === 'seller' && status === 'ready' && dealer ? 'readyDealer' : status;
  // The buyer has the goods; only the cash is still to be recorded.
  if (status === 'delivered' && received && viewer !== 'other') step = 'deliveredReceived';
  // An installed build meets statuses the API added after it shipped; the order still opens, with a plain line.
  return t(`nextStep.${viewer}.${step}`, { buyer, seller, defaultValue: t('nextStep.unknown') });
}
