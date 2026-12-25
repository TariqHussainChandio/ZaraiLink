// The reviews module's English and Urdu text, registered with i18next under the "reviews" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('reviews', { en, ur });

/** The reviews module's translate function: `t('summary.none')`. */
export function useReviewsText() {
  return useTranslation('reviews').t;
}
