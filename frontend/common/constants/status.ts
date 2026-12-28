// Status vocabulary: the tone, icon and label shown for every status in the app.
import {
  ArrowLeftRight,
  BadgeCheck,
  Ban,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleQuestionMark,
  CircleX,
  Clock,
  FileCheck,
  FileMinus,
  FilePlus,
  Gavel,
  Hourglass,
  LoaderCircle,
  Lock,
  type LucideIcon,
  MessageCircle,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  PackageX,
  Receipt,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  TriangleAlert,
  Truck,
  Undo2,
  Wallet,
} from 'lucide-react-native';
import type { ReportStatus } from '../../admin';
import type { ConsultationStatus, VerificationStatus } from '../../expert';
import type { ToneKey } from '../../theme';
import { commonText } from '../../config/commonText';
import type { ListingStatus } from '../marketplace';
import type { OrderStatus } from '../orders';
import type { PaymentStatus } from '../payments';

// The status vocabulary (A2, D14; kept by D15, Rate Board): every status the app shows maps to one tone,
// one icon and one label, so the same state reads the same on every screen. Status is never colour alone: StatusBadge
// always draws the icon and the word. Tones: warning = waiting on someone, info = in flight, success = settled well,
// neutral = ended or unknown, danger = stopped or failed (the only solid badge).
interface StatusMeta {
  tone: ToneKey;
  icon: LucideIcon;
  /** The word, in the language shown when it is read (D21). */
  readonly label: string;
}

// Builds one status entry from a tone, an icon and its text key under `status.` in the common namespace. The label is
// a getter, so it is looked up when a screen reads it, in the language of that moment, never at import time (D21).
function meta(tone: ToneKey, icon: LucideIcon, key: string): StatusMeta {
  return {
    tone,
    icon,
    get label() {
      return commonText(`status.${key}`);
    },
  };
}

const order: Record<OrderStatus, StatusMeta> = {
  // O3: an online order, not yet the seller's.
  awaiting_payment: meta('warning', Wallet, 'order.awaiting_payment'),
  pending: meta('warning', Clock, 'order.pending'),
  confirmed: meta('info', Check, 'order.confirmed'),
  processing: meta('info', LoaderCircle, 'order.processing'),
  ready: meta('info', PackageCheck, 'order.ready'),
  // D5 (A4): the goods have left the seller, and so has the stock. The buyer collects or receives them by whatever
  // arrangement the two made; ZaraiLink tracks no delivery (BR-10).
  dispatched: meta('info', Truck, 'order.dispatched'),
  // D24: with the buyer, waiting for the cash, the buyer's word or the few days in which to report a problem.
  delivered: meta('info', PackageOpen, 'order.delivered'),
  completed: meta('success', CircleCheck, 'order.completed'),
  cancelled: meta('neutral', CircleX, 'order.cancelled'),
  rejected: meta('danger', Ban, 'order.rejected'),
  payment_failed: meta('danger', TriangleAlert, 'order.payment_failed'),
  disputed: meta('warning', Gavel, 'order.disputed'),
  // BR-11: ZaraiLink holds no money, so "Refunded" would read as if the platform paid it back. The enum value stays
  // `refunded`; the label says what happened: an admin settled the dispute for the buyer, and the seller refunds them
  // directly, off the platform.
  refunded: meta('neutral', Receipt, 'order.refunded'),
  expired: meta('neutral', Hourglass, 'order.expired'),
  delivery_failed: meta('warning', PackageX, 'order.delivery_failed'),
  returned: meta('neutral', Undo2, 'order.returned'),
};

// BR-11: payments go straight from buyer to seller; there is no held, escrow or release state.
const payment: Record<PaymentStatus, StatusMeta> = {
  pending: meta('warning', Clock, 'payment.pending'),
  processing: meta('info', LoaderCircle, 'payment.processing'),
  successful: meta('success', CircleCheck, 'payment.successful'),
  failed: meta('danger', TriangleAlert, 'payment.failed'),
  cancelled: meta('neutral', CircleX, 'payment.cancelled'),
  // BR-11: the seller returned the money to the buyer themselves; the platform never held it.
  refunded: meta('neutral', Receipt, 'payment.refunded'),
};

// SRDS §13: dealer and expert applications.
const application: Record<VerificationStatus, StatusMeta> = {
  pending: meta('warning', Hourglass, 'application.pending'),
  approved: meta('success', BadgeCheck, 'application.approved'),
  rejected: meta('danger', CircleX, 'application.rejected'),
  suspended: meta('neutral', Lock, 'application.suspended'),
};

const consultation: Record<ConsultationStatus, StatusMeta> = {
  requested: meta('warning', Clock, 'consultation.requested'),
  accepted: meta('info', Check, 'consultation.accepted'),
  in_progress: meta('info', MessageCircle, 'consultation.in_progress'),
  resolved: meta('success', CircleCheck, 'consultation.resolved'),
  closed: meta('neutral', Lock, 'consultation.closed'),
  rejected: meta('danger', Ban, 'consultation.rejected'),
  cancelled: meta('neutral', CircleX, 'consultation.cancelled'),
  expired: meta('neutral', Hourglass, 'consultation.expired'),
};

const listing: Record<ListingStatus, StatusMeta> = {
  active: meta('success', Check, 'listing.active'),
  inactive: meta('neutral', CirclePause, 'listing.inactive'),
  sold: meta('neutral', Tag, 'listing.sold'),
};

const report: Record<ReportStatus, StatusMeta> = {
  open: meta('warning', CircleAlert, 'report.open'),
  investigating: meta('info', Search, 'report.investigating'),
  resolved: meta('success', CircleCheck, 'report.resolved'),
  dismissed: meta('neutral', CircleX, 'report.dismissed'),
};

// Stock as the dealer sees it; "Stock not known" is what a buyer sees when the inventory system does not answer.
const stock = {
  in_stock: meta('success', Check, 'stock.in_stock'),
  low_stock: meta('warning', TriangleAlert, 'stock.low_stock'),
  out_of_stock: meta('danger', Ban, 'stock.out_of_stock'),
  unknown: meta('neutral', CircleQuestionMark, 'stock.unknown'),
};

// An application's required document: what it still needs from the person, what is attached, and what may be skipped.
const document = {
  needed: meta('warning', FilePlus, 'document.needed'),
  added: meta('success', FileCheck, 'document.added'),
  optional: meta('neutral', FileMinus, 'document.optional'),
};

// A6: a disease knowledge entry stays a draft until a qualified agronomist reviews it.
const knowledge = {
  pending_review: meta('warning', Hourglass, 'knowledge.pending_review'),
  reviewed: meta('success', BadgeCheck, 'knowledge.reviewed'),
};

// B3: what happened when a marketplace dispatch reached the dealer's inventory (inventory_sync_log).
const sync = {
  applied: meta('success', CircleCheck, 'sync.applied'),
  skipped_duplicate: meta('neutral', CircleDashed, 'sync.skipped_duplicate'),
  failed: meta('danger', CircleX, 'sync.failed'),
};

// A6: the expert's verdict on a case, kept apart from the AI assessment (SRDS §35).
const assessment = {
  agree: meta('success', Check, 'assessment.agree'),
  correct: meta('warning', CircleAlert, 'assessment.correct'),
  additional_diagnosis: meta('info', Search, 'assessment.additional_diagnosis'),
  request_information: meta('neutral', MessageCircle, 'assessment.request_information'),
};

// B4: where a stock movement came from (SRDS §22, the movement sources of inventory_movements). Losses read neutral, not
// danger: a recorded expiry is the ledger working, not a failure.
const movement = {
  ZARAILINK_ORDER: meta('info', ShoppingBag, 'movement.ZARAILINK_ORDER'),
  ZARAILINK_RETURN: meta('info', Undo2, 'movement.ZARAILINK_RETURN'),
  LOCAL_SALE: meta('info', Receipt, 'movement.LOCAL_SALE'),
  PURCHASE: meta('success', PackageCheck, 'movement.PURCHASE'),
  RESTOCK: meta('success', PackagePlus, 'movement.RESTOCK'),
  MANUAL_ADJUSTMENT: meta('warning', SlidersHorizontal, 'movement.MANUAL_ADJUSTMENT'),
  DAMAGE: meta('neutral', PackageX, 'movement.DAMAGE'),
  EXPIRY: meta('neutral', Hourglass, 'movement.EXPIRY'),
  TRANSFER: meta('info', ArrowLeftRight, 'movement.TRANSFER'),
  SUPPLIER_RETURN: meta('neutral', ArrowLeftRight, 'movement.SUPPLIER_RETURN'),
  OTHER: meta('neutral', CircleDashed, 'movement.OTHER'),
};

// B4: a purchase from a supplier; only a received one has added stock.
const purchase = {
  draft: meta('warning', Clock, 'purchase.draft'),
  part_received: meta('info', PackageCheck, 'purchase.part_received'),
  received: meta('success', PackageCheck, 'purchase.received'),
  cancelled: meta('neutral', CircleX, 'purchase.cancelled'),
};

// B4: SRDS §25, whether a product's ledger adds up to its current stock.
const reconciliation = {
  balanced: meta('success', Check, 'reconciliation.balanced'),
  unbalanced: meta('danger', TriangleAlert, 'reconciliation.unbalanced'),
};

// All status tables, keyed by kind (order, payment, application...).
export const STATUS = {
  order,
  payment,
  application,
  consultation,
  listing,
  report,
  stock,
  knowledge,
  sync,
  assessment,
  movement,
  purchase,
  reconciliation,
  document,
} as const;

export type StatusKind = keyof typeof STATUS;
export type StatusOf<K extends StatusKind> = keyof (typeof STATUS)[K];

/** A status's tone, icon and word. Read statuses through this, never by indexing STATUS: an installed build meets API
 * values it does not know yet (a status added after it was built), and an unknown one must read as a neutral word, not crash
 * the screen that shows it. */
export function statusMeta<K extends StatusKind>(kind: K, status: StatusOf<K> | string): StatusMeta {
  const table: Partial<Record<string, StatusMeta>> = STATUS[kind];
  const key = String(status);
  // Own keys only: a value such as "constructor" must not pick up something the object inherits.
  const known = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
  return known ?? { tone: 'neutral', icon: CircleDashed, label: sentenceCase(key) };
}

// Turns "in_transit" into "In transit" for a status the app does not know yet.
function sentenceCase(value: string): string {
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
