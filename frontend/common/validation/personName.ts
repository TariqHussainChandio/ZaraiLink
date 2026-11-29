// Zod rule for a person's name: letters (English or Urdu) and single spaces only.
import { z } from 'zod';
import { i18n } from '../../config/i18n';
import { commonText } from '../../config/commonText';

// D20: a person's name is letters only, one space between words; no digits, no symbols. Letters are English (A–Z) and
// the Arabic-script letters Urdu is written in (U+0621–U+064A and U+0671–U+06D3, which leave out the Arabic-Indic and
// Urdu digits and the Urdu punctuation), so "Muhammad Ali" and "محمد علی" are both names. The ranges are written out
// rather than as `\p{L}`, which Hermes does not support in every version this app may run on.
const LETTERS = 'A-Za-zء-يٱ-ۓ';
const LETTERS_AND_SPACES = new RegExp(`^[${LETTERS} ]*$`);
const NAME_MAX_LENGTH = 120;

/** Shown under a name field the moment a digit or a symbol is typed. A live binding that follows the language (D21): it
 * is reassigned whenever the language changes, so a screen reading it at render shows the current language. */
export let NAME_CHARACTERS_MESSAGE = commonText('validation.nameCharacters');
i18n.on('languageChanged', () => {
  NAME_CHARACTERS_MESSAGE = commonText('validation.nameCharacters');
});

/** A person's full name: sign-up and Edit profile. The database keeps at most 120 characters (handle_new_user). The
 * messages are looked up when a value is checked, in the language of that moment. */
export const personNameSchema = z
  .string()
  .refine(value => LETTERS_AND_SPACES.test(value), { error: () => commonText('validation.nameCharacters') })
  .refine(value => !value.includes('  '), { error: () => commonText('validation.nameSpaces') })
  .refine(value => value.trim().length >= 2, { error: () => commonText('validation.nameRequired') })
  .refine(value => value.trim().length <= NAME_MAX_LENGTH, { error: () => commonText('validation.nameTooLong', { count: NAME_MAX_LENGTH }) });
