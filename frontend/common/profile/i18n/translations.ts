// The profile module's English and Urdu text, registered with i18next under the "profile" namespace (D21).
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('profile', { en, ur });

/** The profile module's translate function: `t('language.title')`. */
export function useProfileText() {
  return useTranslation('profile').t;
}

/** The translate function's type, for the form schemas, which are built at render time from it (never at import). */
export type ProfileText = ReturnType<typeof useProfileText>;

/** For text made outside React (a thrown error): read in the current language when it is called. */
export function profileText(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, { ...options, ns: 'profile' });
}
