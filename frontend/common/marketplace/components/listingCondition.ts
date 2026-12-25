import type { MarketplaceText } from '../i18n/translations';

/** The words a listing's condition is stored as. `condition` is free text (the form takes any words, and the API and older
 * listings write lowercase keys such as "new"), so a known key gets its label (`condition.<key>`, in the current language)
 * and any other text is shown in sentence case with underscores read as spaces, never as the raw stored value (A8
 * finding). Text a seller typed is theirs and is not translated (D21). */
const KNOWN = ['new', 'used', 'like_new', 'refurbished'];

// Returns the readable label of a condition, or null when it is empty.
export function conditionLabel(t: MarketplaceText, condition: string | null | undefined): string | null {
  const text = condition?.trim();
  if (!text) return null;
  const key = text.toLowerCase().replace(/[\s-]+/g, '_');
  if (KNOWN.includes(key)) return t(`condition.${key}`);
  const spaced = text.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
