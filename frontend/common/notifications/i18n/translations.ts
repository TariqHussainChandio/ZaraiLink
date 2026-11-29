// The notifications module's English and Urdu text, registered with i18next under the "notifications" namespace (D21).
// A notification is stored as `type` + `payload`; the app writes its words, so each type's text lives here.
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('notifications', { en, ur });

/** The notifications module's translate function: `t('list.markAll')`. */
export function useNotificationsText() {
  return useTranslation('notifications').t;
}

export type NotificationsText = ReturnType<typeof useNotificationsText>;
