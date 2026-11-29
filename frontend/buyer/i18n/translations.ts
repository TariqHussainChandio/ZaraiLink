// The buyer module's English and Urdu text, registered with i18next under the "buyer" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('buyer', { en, ur });

/** The buyer module's translate function: `t('wishlist.emptyTitle')`. */
export function useBuyerText() {
  return useTranslation('buyer').t;
}
