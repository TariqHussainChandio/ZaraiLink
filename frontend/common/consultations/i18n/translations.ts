// The consultations module's English and Urdu text, registered with i18next under the "consultations" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('consultations', { en, ur });

/** The consultations module's translate function: `t('list.active')`. */
export function useConsultationsText() {
  return useTranslation('consultations').t;
}

/** The translate function as a value, for helpers that build text outside a component (`priorityLabel`). */
export type ConsultationsText = ReturnType<typeof useConsultationsText>;
