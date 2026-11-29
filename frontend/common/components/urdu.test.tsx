import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { i18n } from '../../config/i18n';
import { ERROR_CODE_MESSAGES, errorMessage } from '../../utils/errorMessage';
import { formatAgo } from '../../utils/dates';
import { PAYMENT_METHOD_LABELS } from '../constants/labels';
import { ROLE_LABELS } from '../constants/roles';
import { statusMeta } from '../constants/status';
import { OrderTimeline } from './OrderTimeline';
import { PriceBreakdown } from './PriceBreakdown';
import { StatusBadge } from './StatusBadge';

// D21: the shared text (the common namespace) in Urdu. Each test switches i18next to Urdu and back, so every other test
// in the suite still runs in English.
beforeEach(async () => {
  await i18n.changeLanguage('ur');
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('the shared components in Urdu', () => {
  it('shows a status in Urdu, looked up when it is drawn', async () => {
    await render(<StatusBadge kind="order" status="pending" />);
    expect(screen.getByText('زیرِ التوا')).toBeTruthy();
    expect(screen.queryByText('Pending')).toBeNull();
  });

  it('shows the order timeline in Urdu, with the steps spoken in Urdu', async () => {
    await render(<OrderTimeline status="confirmed" />);
    expect(screen.getByText('آرڈر دیا گیا')).toBeTruthy();
    expect(screen.getByLabelText('فروخت کنندہ نے تصدیق کی, موجودہ مرحلہ')).toBeTruthy();
  });

  it('keeps the delivery charge on its own line in Urdu (BR-09)', async () => {
    await render(<PriceBreakdown subtotal={1000} delivery={200} />);
    expect(screen.getByText('ڈلیوری چارج')).toBeTruthy();
    expect(screen.getByText('کل')).toBeTruthy();
  });
});

describe('the shared text outside React in Urdu', () => {
  it('reads label maps and the status vocabulary in the language of the moment', async () => {
    expect(ROLE_LABELS.farmer).toBe('کسان');
    expect(PAYMENT_METHOD_LABELS.cod).toBe('ڈلیوری پر نقد ادائیگی');
    expect(statusMeta('stock', 'low_stock').label).toBe('اسٹاک کم ہے');
    await i18n.changeLanguage('en');
    expect(ROLE_LABELS.farmer).toBe('Farmer');
    expect(statusMeta('stock', 'low_stock').label).toBe('Low stock');
  });

  it('maps an error to its Urdu message, and a time to Urdu words with Western digits', () => {
    expect(errorMessage(new TypeError('Network request failed'))).toBe(ERROR_CODE_MESSAGES.network);
    expect(ERROR_CODE_MESSAGES.network).toContain('انٹرنیٹ');
    const now = new Date('2026-11-25T10:00:00Z');
    expect(formatAgo(new Date('2026-11-25T09:55:00Z'), { now })).toBe('5 منٹ پہلے');
  });

  it('has an Urdu text for every English one, with the same placeholders', () => {
    const en = i18n.getResourceBundle('en', 'common') as Record<string, unknown>;
    const ur = i18n.getResourceBundle('ur', 'common') as Record<string, unknown>;
    const flatten = (node: unknown, prefix = ''): Record<string, string> =>
      typeof node === 'string'
        ? { [prefix]: node }
        : Object.assign({}, ...Object.entries(node as object).map(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k)));
    const enFlat = flatten(en);
    const urFlat = flatten(ur);
    expect(Object.keys(urFlat).sort()).toEqual(Object.keys(enFlat).sort());
    const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();
    for (const [key, text] of Object.entries(enFlat)) {
      // English adds an "s" to the unit; Urdu keeps the unit as it is, with the same one placeholder.
      expect([key, placeholders(urFlat[key] ?? '')]).toEqual([key, placeholders(text)]);
    }
  });
});
