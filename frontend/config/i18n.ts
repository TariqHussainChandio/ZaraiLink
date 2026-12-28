// i18next setup (D21): English is the source language and the fallback; each module registers its own namespace.
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { logger } from '../utils/logger';

/** The languages the app can show. English is the source; a missing Urdu string falls back to it. */
export type Language = 'en' | 'ur';

// Initialised synchronously with no resources: each module adds its own text through registerTranslations(), so its
// strings live in its own `i18n/` folder and shared code never imports a module (the module-boundary rule).
const i18n = createInstance();

// Android takes a paragraph's direction from its first letter, so an Urdu sentence that opens with a Latin name
// ("{{name}} نے ...") is laid out left to right and reads out of order. A right-to-left mark in front settles it.
const OPENS_LATIN = /^[^A-Za-z\u0600-\u06FF]*[A-Za-z]/;
const HAS_URDU = /[\u0600-\u06FF]/;
const rtlStart = {
  type: 'postProcessor' as const,
  name: 'rtlStart',
  process: (value: string) =>
    i18n.language === 'ur' && typeof value === 'string' && OPENS_LATIN.test(value) && HAS_URDU.test(value) ? `\u200F${value}` : value,
};

i18n
  .use(initReactI18next)
  .use(rtlStart)
  .init({
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: ['en', 'ur'],
    resources: {},
    initAsync: false,
    // React already escapes what it renders; escaping again would show &amp; for "&".
    interpolation: { escapeValue: false },
    returnNull: false,
    postProcess: ['rtlStart'],
  })
  .catch((error: unknown) => logger.warn('i18n: setup failed', error));

type Strings = Record<string, unknown>;

/** Adds one module's English and Urdu text under its namespace. Safe to call more than once. */
export function registerTranslations(namespace: string, strings: { en: Strings; ur: Strings }): void {
  if (i18n.hasResourceBundle('en', namespace)) return;
  i18n.addResourceBundle('en', namespace, strings.en);
  i18n.addResourceBundle('ur', namespace, strings.ur);
}

export { i18n };
