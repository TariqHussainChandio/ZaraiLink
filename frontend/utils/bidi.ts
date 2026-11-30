// Keeps text that reads left to right in its own order inside a right-to-left (Urdu) screen (D21).
import { I18nManager } from 'react-native';

/** A phone number or similar figure group. Without the isolate marks Android orders the space-separated groups right to
 * left, and "0307 2478270" shows as "2478270 0307". Only the display changes: the stored value is untouched. */
export function ltrText(value: string): string {
  return I18nManager.isRTL ? `⁦${value}⁩` : value;
}
