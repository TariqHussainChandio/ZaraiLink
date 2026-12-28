import { movement } from '../testUtils/fixtures';
import { canUndo, ledgerKey, reversedIds } from './undo';

const NOW = Date.parse('2026-10-15T12:00:00Z');

describe('canUndo (mirrors undo_movement)', () => {
  it('offers a recent hand entry and transfer', () => {
    expect(canUndo(movement(), new Set(), NOW)).toBe(true);
    expect(canUndo(movement({ source: 'TRANSFER' }), new Set(), NOW)).toBe(true);
  });

  it.each(['ZARAILINK_ORDER', 'ZARAILINK_RETURN', 'PURCHASE'] as const)('never offers %s', source => {
    expect(canUndo(movement({ source }), new Set(), NOW)).toBe(false);
  });

  it('not twice, not an undo itself, and not after 24 hours', () => {
    const list = [movement(), movement({ id: 'mov-2', direction: 'out', reversal_of: 'mov-1' })];
    expect(canUndo(list[0]!, reversedIds(list), NOW)).toBe(false);
    expect(canUndo(list[1]!, reversedIds(list), NOW)).toBe(false);
    expect(canUndo(movement(), new Set(), NOW + 25 * 60 * 60 * 1000)).toBe(false);
  });

  it('words transfers and counts by their direction, and an undo as an undo', () => {
    expect(ledgerKey(movement({ source: 'LOCAL_SALE' }))).toBe('LOCAL_SALE');
    expect(ledgerKey(movement({ source: 'TRANSFER', direction: 'out' }))).toBe('TRANSFER_out');
    expect(ledgerKey(movement({ reversal_of: 'x' }))).toBe('undone');
  });
});
