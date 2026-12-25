// Zod rule and helper text for new passwords, matching Supabase Auth's own rule.
import { z } from 'zod';
import { i18n } from '../../config/i18n';
import { commonText } from '../../config/commonText';

// The one password rule (D15 AU findings): it matches what Supabase Auth enforces (supabase/config.toml,
// `minimum_password_length = 8`, `password_requirements = "letters_digits"`), so a password the form accepts is never
// refused by the server afterwards, and every screen that sets a password says the same thing.
const PASSWORD_MIN_LENGTH = 8;

// The helper in the language shown now.
const helperText = () => commonText('validation.passwordHelper', { count: PASSWORD_MIN_LENGTH });

/** Shown under a new-password field before anything is typed, and as the error when the rule is not met. A live binding
 * that follows the language (D21): it is reassigned whenever the language changes, so a screen reading it at render
 * shows the current language. */
export let PASSWORD_HELPER = helperText();
i18n.on('languageChanged', () => {
  PASSWORD_HELPER = helperText();
});

/** A new password: sign-up, reset and change. Signing in only checks that something was typed. The message is looked up
 * when a value is checked. */
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: helperText })
  .regex(/[A-Za-z]/, { error: helperText })
  .regex(/\d/, { error: helperText });
