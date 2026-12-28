// An order's status history as the admin's order detail reads it (SRDS §14). Re-exported from the generated contract
// (AGENTS.md rule 9).
export type { OrderStatusHistoryEntry } from '../../services/api/generated/types.gen';

/** The outcomes the order status graph allows from a dispute (guard_orders_update): one of three ways. */
export type DisputeOutcome = 'refunded' | 'returned' | 'completed';
