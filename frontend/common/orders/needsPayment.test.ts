import { orderNeedsPayment } from './needsPayment';

const pay = (
  method: string,
  status: string,
  created_at = '2026-12-26T10:00:00Z',
) => ({ method, status, created_at });

describe('orderNeedsPayment', () => {
  it('is true with no payment yet, or from an older server that sends none', () => {
    expect(orderNeedsPayment({ payments: [] })).toBe(true);
    expect(orderNeedsPayment({})).toBe(true);
  });
  it('is true for an unfinished or declined gateway payment', () => {
    for (const status of ['pending', 'processing', 'failed', 'cancelled']) {
      expect(orderNeedsPayment({ payments: [pay('jazzcash', status)] })).toBe(
        true,
      );
    }
  });
  it('is false once paid or refunded, and for cash on delivery', () => {
    expect(orderNeedsPayment({ payments: [pay('card', 'successful')] })).toBe(
      false,
    );
    expect(orderNeedsPayment({ payments: [pay('card', 'refunded')] })).toBe(
      false,
    );
    expect(orderNeedsPayment({ payments: [pay('cod', 'pending')] })).toBe(
      false,
    );
  });
  it('judges by the latest payment: a retry after a decline counts', () => {
    const payments = [
      pay('card', 'failed', '2026-12-26T10:00:00Z'),
      pay('card', 'successful', '2026-12-26T10:05:00Z'),
    ];
    expect(orderNeedsPayment({ payments })).toBe(false);
  });
});
