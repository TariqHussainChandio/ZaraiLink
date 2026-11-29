// The shared text (components, constants, navigation, error messages) in English and Urdu, registered with i18next
// under the "common" namespace (D21). It lives in shared config, not in frontend/common/, so every shared folder may use
// it: a frontend/common/<folder> of its own would be a feature module to the module-boundary rule.
import type { TOptions } from 'i18next';
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from './i18n';
import en from './locales/common.en.json';
import ur from './locales/common.ur.json';

registerTranslations('common', { en, ur });

/** The shared translate function, for components: `t('button.retry')`. */
export function useCommonText() {
  return useTranslation('common').t;
}

/** The same text for code outside React (label maps, error messages, the status vocabulary). It reads the language at
 * the moment it is called, so call it when the text is shown, never at import time: the language is not set yet then. */
export function commonText(key: string, options: TOptions = {}): string {
  return i18n.t(`common:${key}`, options) as string;
}

/** A record whose every value is looked up when it is read: `labels.cod` gives the text in the language of that moment.
 * Lets a constant such as `PAYMENT_METHOD_LABELS` keep its `Record<K, string>` shape for its callers while it follows
 * the language. `keys` maps each record key to its text key in the `common` namespace. */
export function lazyText<K extends string>(keys: Record<K, string>): Record<K, string> {
  const record = {} as Record<K, string>;
  for (const name of Object.keys(keys) as K[]) {
    Object.defineProperty(record, name, { enumerable: true, get: () => commonText(keys[name]) });
  }
  return Object.freeze(record);
}
