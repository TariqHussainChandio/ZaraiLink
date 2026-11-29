// The Scan Disease module's English and Urdu text, registered with i18next under the "ai" namespace (D21).
// Only the app's own words live here: the disease name, symptoms, treatment, precautions, advisory and disclaimer come
// from the server's report (BR-13), which answers in the request language (C2).
import { useTranslation } from 'react-i18next';
import { i18n, registerTranslations } from '../../config/i18n';
import en from './en.json';
import ur from './ur.json';

registerTranslations('ai', { en, ur });

/** The Scan Disease module's translate function: `t('result.symptoms')`. */
export function useAiText() {
  return useTranslation('ai').t;
}

/** For text made outside React (the expert hand-off subject, a thrown error): read in the current language when it is
 * called, never at import time. */
export function aiText(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, { ...options, ns: 'ai' });
}

/** A supported crop's name in the current language, by its stable key (`tomato`, `bell-pepper`). The model's crop list
 * is derived on the server from its class names (D16); a crop this table does not know yet keeps the server's name. */
export function cropName(crop: { key: string; name: string }): string {
  return i18n.t(`crops.${crop.key}`, { ns: 'ai', defaultValue: crop.name });
}
