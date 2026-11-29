// The messaging module's English and Urdu text, registered with i18next under the "messaging" namespace (D21).
import { useTranslation } from 'react-i18next';
import { registerTranslations } from '../../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('messaging', { en, ur });

/** The messaging module's translate function: `t('chatInput.send')`. */
export function useMessagingText() {
  return useTranslation('messaging').t;
}

/** The translate function handed to the pure helpers (row building, previews, announcements), which run inside a
 * component that already holds it. */
export type MessagingText = ReturnType<typeof useMessagingText>;
