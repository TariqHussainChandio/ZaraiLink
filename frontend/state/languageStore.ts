// Zustand store for the language the person chose (English or Urdu), saved on the device (D21).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Language } from '../config/i18n';

interface LanguageState {
  language: Language;
  /** True once the person picked a language on this device (the Language choice), as opposed to the phone's default or
   * the language adopted from their profile. A picked language wins over the profile's and is saved to it; otherwise the
   * profile's is adopted, so the choice follows the person to another phone (useLanguage.ts). Cleared at sign-out. */
  explicit: boolean;
  /** The person's own pick: shown, and remembered as explicit. */
  choose: (language: Language) => void;
  /** A language the app set by itself (adopted from the profile): shown, not explicit. */
  setLanguage: (language: Language) => void;
  /** Forgets that the language was picked here, so the next account adopts its own profile's. */
  clearExplicit: () => void;
}

// The first launch follows the phone: Urdu when the phone's first language is Urdu, English otherwise.
function phoneLanguage(): Language {
  return getLocales()[0]?.languageCode === 'ur' ? 'ur' : 'en';
}

// The saved language choice and its setters.
export const useLanguageStore = create<LanguageState>()(
  persist(
    set => ({
      language: phoneLanguage(),
      explicit: false,
      choose: language => set({ language, explicit: true }),
      setLanguage: language => set({ language }),
      clearExplicit: () => set({ explicit: false }),
    }),
    {
      name: 'zarailink-language',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({ language: state.language, explicit: state.explicit }),
    },
  ),
);
