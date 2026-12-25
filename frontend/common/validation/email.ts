// Zod rule and message for email fields on the auth forms.
import { z } from 'zod';
import { i18n } from '../../config/i18n';
import { commonText } from '../../config/commonText';

/** Shown under an email field while what is typed is not yet a valid address. A live binding that follows the language
 * (D21): it is reassigned whenever the language changes, so a screen reading it at render shows the current language. */
export let EMAIL_MESSAGE = commonText('validation.emailInvalid');
i18n.on('languageChanged', () => {
  EMAIL_MESSAGE = commonText('validation.emailInvalid');
});

/** An email address on every auth form: any valid address (D20), checked as it is typed. The messages are looked up when
 * a value is checked, in the language of that moment. */
export const emailSchema = z
  .string()
  .trim()
  .min(1, { error: () => commonText('validation.emailRequired') })
  .email({ error: () => commonText('validation.emailInvalid') });
