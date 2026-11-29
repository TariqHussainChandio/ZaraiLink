// The admin console's English and Urdu text, registered with i18next under the "admin" namespace (D21, Plan C admin
// extension, 2026-11-28). Status and role words are not here: they come from the shared statusMeta and ROLE_LABELS.
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('admin', { en, ur });

/** The admin console's translate function: `t('dashboard.title')`. */
export function useAdminText() {
  return useTranslation('admin').t;
}

/** The translate function's type, for helpers that build text from it (the audit summaries, form schemas). */
export type AdminText = ReturnType<typeof useAdminText>;

/** For text made outside React (a thrown error, a label map): read in the current language when it is called. */
export function adminText(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, { ...options, ns: 'admin' });
}
