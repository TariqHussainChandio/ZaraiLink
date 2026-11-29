// The payments module's English and Urdu text, registered with i18next under the "payments" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('payments', { en, ur });

/** The payments module's translate function: `t('methods.cod')`. */
export function usePaymentsText() {
  return useTranslation('payments').t;
}
