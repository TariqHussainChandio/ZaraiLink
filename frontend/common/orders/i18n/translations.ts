// The orders module's English and Urdu text, registered with i18next under the "orders" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('orders', { en, ur });

/** The orders module's translate function: `t('cart.checkout')`. */
export function useOrdersText() {
  return useTranslation('orders').t;
}

/** The translate function as a value, for helpers that build text outside a component (`orderNextStep`). */
export type OrdersText = ReturnType<typeof useOrdersText>;
