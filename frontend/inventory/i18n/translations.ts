// The inventory system's English and Urdu text, registered with i18next under the "inventory" namespace (D21).
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('inventory', { en, ur });

/** The inventory system's translate function: `t('dashboard.lowStock')`. */
export function useInventoryText() {
  return useTranslation('inventory').t;
}

/** The translate function handed to the pure helpers (report views, form rules), which run inside a component that
 * already holds it. Tests pass `i18n.getFixedT('en', 'inventory')`. */
export type InventoryText = ReturnType<typeof useInventoryText>;

/** For text made outside React (an error mapper, a thrown error): read in the current language when it is called,
 * never at import time, when the language is not set yet. */
export function inventoryText(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, { ...options, ns: 'inventory' });
}
