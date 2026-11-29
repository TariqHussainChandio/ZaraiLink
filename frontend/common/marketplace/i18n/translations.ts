// The marketplace module's English and Urdu text, registered with i18next under the "marketplace" namespace (D21).
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('marketplace', { en, ur });

/** The marketplace module's translate function: `t('browse.noMatch')`. */
export function useMarketplaceText() {
  return useTranslation('marketplace').t;
}

/** The translate function as a value, for helpers that build text outside a component (`conditionLabel`). */
export type MarketplaceText = ReturnType<typeof useMarketplaceText>;

/** The same text for code outside React (the listing form's zod messages). It reads the language at the moment it is
 * called, so call it when the message is made (zod calls an `error` function while validating), never at import time. */
export function marketplaceText(key: string): string {
  return i18n.t(`marketplace:${key}`);
}
