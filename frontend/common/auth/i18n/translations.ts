// The auth module's English and Urdu text, registered with i18next under the "auth" namespace (D21).
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('auth', { en, ur });

/** The auth module's translate function: `t('login.title')`. */
export function useAuthText() {
  return useTranslation('auth').t;
}

/** The translate function's type, for the form schemas, which are built at render time from it (never at import). */
export type AuthText = ReturnType<typeof useAuthText>;

/** For text made outside React (the error mappers, a thrown error): read in the current language when it is called. */
export function authText(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, { ...options, ns: 'auth' });
}
