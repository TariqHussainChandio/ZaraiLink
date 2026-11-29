// The dealer module's English and Urdu text, registered with i18next under the "dealer" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('dealer', { en, ur });

/** The dealer module's translate function: `t('dashboard.yourShop')`. */
export function useDealerText() {
  return useTranslation('dealer').t;
}
