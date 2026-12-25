// The farmer module's English and Urdu text, registered with i18next under the "farmer" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('farmer', { en, ur });

/** The farmer module's translate function: `t('farmList.add')`. */
export function useFarmerText() {
  return useTranslation('farmer').t;
}

/** The translate function's type, for the form schemas and the display helpers in `constants/forms.ts`, which are
 * called at render time with it (never at import, when the language is not set yet). */
export type FarmerText = ReturnType<typeof useFarmerText>;
