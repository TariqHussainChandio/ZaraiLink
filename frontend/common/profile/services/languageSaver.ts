// D21: how a signed-in person's language reaches their profile (`PATCH /api/v1/profile` with `preferred_language`).
// Shared code may not import a module's service, so the shared language hook (frontend/hooks/useLanguage.ts) is handed
// this saver. App.tsx registers it once at start-up, before connectLanguageToProfile(), so it is in place for the whole
// session, including the moment of sign-in, when a language picked on the device is pushed to the profile. The hook
// calls it only for a signed-in person and logs a failed save rather than showing it.
import { setLanguageSaver } from '../../../hooks/useLanguage';
import { updateProfile } from './profileService';

/** Registers the profile language saver; returns the unregister, for the root's clean-up. */
export function registerProfileLanguageSaver(): () => void {
  setLanguageSaver(language => updateProfile({ preferred_language: language }));
  return () => setLanguageSaver(null);
}
