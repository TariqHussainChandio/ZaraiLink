// Inventory: which ledger entries the dealer may still undo (mirrors undo_movement, D30).
import type { Movement, MovementSource } from '../types/inventory';

/** Written by the marketplace or by receiving a purchase, each with its own flow. */
const NOT_BY_HAND: readonly MovementSource[] = ['ZARAILINK_ORDER', 'ZARAILINK_RETURN', 'PURCHASE'];

const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

/** The entries of `movements` that an undo in the same list already reverses. */
export function reversedIds(movements: readonly Movement[]): Set<string> {
  return new Set(movements.flatMap(movement => (movement.reversal_of ? [movement.reversal_of] : [])));
}

/** True when an Undo button belongs on this entry. The database has the last word; this only hides hopeless ones. */
export function canUndo(movement: Movement, reversed: ReadonlySet<string>, now: number = Date.now()): boolean {
  return (
    !movement.reversal_of &&
    !reversed.has(movement.id) &&
    !NOT_BY_HAND.includes(movement.source) &&
    now - Date.parse(movement.created_at) < UNDO_WINDOW_MS
  );
}

/** The words of a ledger entry (`ledger.<key>`): what happened, as the dealer would say it. */
export function ledgerKey(movement: Movement): string {
  if (movement.reversal_of) return 'undone';
  if (movement.source === 'TRANSFER' || movement.source === 'MANUAL_ADJUSTMENT') {
    return `${movement.source}_${movement.direction}`;
  }
  return movement.source;
}
