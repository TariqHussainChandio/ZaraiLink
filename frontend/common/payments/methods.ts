// Payment method names, in the current language (D21).
import { useCallback } from 'react';
import { usePaymentsText } from './i18n/translations';

// The methods this build knows, so a stored value it does not know is recognised.
// `bank_transfer` is no longer offered but rows that used it still show its name.
const METHODS: readonly string[] = [
  'cod',
  'jazzcash',
  'easypaisa',
  'card',
  'bank_transfer',
];

/** Names a payment method in sentence case (D15) and the current language. A payment row stores its method as text; a
 * value this build does not know is shown as stored. */
export function usePaymentMethodName(): (method: string) => string {
  const t = usePaymentsText();
  return useCallback(
    (method: string) =>
      METHODS.includes(method) ? t(`methods.${method}`) : method,
    [t],
  );
}
