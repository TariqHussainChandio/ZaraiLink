// The expert module's English and Urdu text, registered with i18next under the "expert" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('expert', { en, ur });

/** The expert module's translate function: `t('dashboard.newRequests')`. */
export function useExpertText() {
  return useTranslation('expert').t;
}
