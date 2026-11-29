// Builds the full light and dark Theme objects from the shared design tokens.
import { borders } from './borders';
import { darkColors, lightColors, type ThemeColors } from './colors';
import { components } from './components';
import { size } from './dimensions';
import { motion } from './motion';
import { shadows } from './shadows';
import { radius, space } from './spacing';
import { fontWeight, typography, urduTypography } from './typography';

// Only colours differ between the themes; type, space, shape, sizes and motion are shared.
const shared = { typography, fontWeight, space, radius, size, borders, shadows, components, motion } as const;

export interface Theme extends Readonly<typeof shared> {
  dark: boolean;
  colors: ThemeColors;
  /** The text a box that hugs its words should draw (a button, a tab, a badge). The same text in English; in Urdu it
   * ends with one space (see `fitUrdu`). Only for what is drawn: never for a spoken label or data. */
  fitText: (text: string) => string;
  /** `numberOfLines` for a short label that sits on one line beside something else (a field's label): 1 in Urdu, where
   * Android's line breaker otherwise wraps Nastaliq that fits and hides the rest (a field label lost "(اردو)" even with
   * `fitText`); unset in English, so a large font can still wrap it. */
  singleLine: 1 | undefined;
}

const sameText = (text: string) => text;

/** React Native sizes a box that hugs its words to the line's measured width, then lays the text out again at exactly
 * that width. Nastaliq is shaped across the spaces between words, so Android's line breaker adds the words up a few
 * pixels wider than the measurement and wraps the last word onto a second line the box hides: "آرڈر دیں" showed as
 * "آرڈر" (D21 emulator walk, 2026-11-29). The measurement counts a trailing space, but the line breaker lets one hang
 * past the edge, so the space gives exactly the slack the breaker needs, and draws nothing. */
const fitUrdu = (text: string) => (text === '' || text.endsWith(' ') ? text : `${text} `);

// The two complete themes; ThemeProvider picks one based on the dark-mode setting.
export const lightTheme: Theme = { ...shared, dark: false, colors: lightColors, fitText: sameText, singleLine: undefined };
export const darkTheme: Theme = { ...shared, dark: true, colors: darkColors, fitText: sameText, singleLine: undefined };

/** The same theme with its type scale for the language shown: Urdu swaps in Nastaliq with taller lines (D21). */
export function themeForLanguage(theme: Theme, language: 'en' | 'ur'): Theme {
  return language === 'ur' ? { ...theme, typography: urduTypography, fitText: fitUrdu, singleLine: 1 } : theme;
}
