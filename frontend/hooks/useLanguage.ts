// The language the app shows, its direction, and the root effect that applies both (D21).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reloadAppAsync } from 'expo';
import { useEffect, useState } from 'react';
import { I18nManager } from 'react-native';
import { ENV } from '../config/env';
import { i18n, type Language } from '../config/i18n';
import type { Profile } from '../common/types/profile';
import { useAuthStore } from '../state/authStore';
import { useLanguageStore } from '../state/languageStore';
import { logger } from '../utils/logger';

// Remembers which direction the last restart was for, so a restart that did not take cannot loop.
const DIRECTION_RELOAD_KEY = 'zarailink-direction-reload';

/** The language shown: the person's choice, for every role (the maintainer, 2026-11-25), while Urdu is offered only
 * behind the preview flag. Screens not yet translated (the admin console among them) fall back to English text. */
function effectiveLanguage(chosen: Language): Language {
  return ENV.urduPreview ? chosen : 'en';
}

/** The language shown, outside React: the persisted query cache tags what it writes with it (queryClient.ts). */
export function shownLanguage(): Language {
  return effectiveLanguage(useLanguageStore.getState().language);
}

/** Saves a signed-in person's choice to their profile (`profiles.preferred_language`), which the emails follow (D21). */
type LanguageSaver = (language: Language) => Promise<unknown>;
let saveToProfile: LanguageSaver | null = null;

/** Hook point for the profile module (lane zl-accounts): it registers how the choice reaches the profile, through its
 * own profile service (`PATCH /api/v1/profile` once C2 adds `preferred_language` to the contract). Shared code may not
 * import a module's service, so the saver is handed in. Until one is registered the choice stays on this device. */
export function setLanguageSaver(saver: LanguageSaver | null): void {
  saveToProfile = saver;
}

// The save on its way to the profile, if any. A change of direction restarts the app, and a restart would cut off a
// request still in flight, so the restart waits for it (syncDirection).
let pendingSave: Promise<void> | null = null;

/** The longest a restart waits for the profile save before going ahead. */
const SAVE_WAIT_MS = 3000;

// Sends the language to the profile and keeps the request as the pending save. A failed save is logged, not shown: the
// app already shows the language, and the next sign-in or change saves it again.
function saveLanguage(language: Language): void {
  if (!saveToProfile) return;
  const save = saveToProfile(language)
    .then(() => undefined)
    .catch((error: unknown) => logger.warn('useLanguage: saving the language to the profile failed', error))
    .finally(() => {
      if (pendingSave === save) pendingSave = null;
    });
  pendingSave = save;
}

// Resolves once the pending profile save is done, or after SAVE_WAIT_MS.
function pendingSaveSettled(): Promise<void> {
  const save = pendingSave;
  if (!save) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(resolve, SAVE_WAIT_MS);
    save.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

// The person picked a language here: keep it on the device as their explicit choice and, when they are signed in, on
// their profile too.
function chooseLanguage(language: Language): void {
  useLanguageStore.getState().choose(language);
  if (useAuthStore.getState().status === 'authenticated') saveLanguage(language);
}

/** A profile has arrived (sign-in, or the read at launch). With the preview flag off nothing changes: the app is English.
 * A language picked on this device wins and is saved to the profile; otherwise the profile's own language is adopted, so
 * the choice follows the person to another phone (D21). */
function reconcileWithProfile(profile: Profile): void {
  if (!ENV.urduPreview) return;
  const stored = profile.preferred_language;
  if (stored !== 'en' && stored !== 'ur') return;
  const { language, explicit, setLanguage } = useLanguageStore.getState();
  if (explicit) {
    if (language !== stored) saveLanguage(language);
    return;
  }
  if (language !== stored) setLanguage(stored);
}

/** Started once at the root, like the cart's connection to auth: brings the device's language and the profile's
 * `preferred_language` together whenever a different profile arrives, and forgets an explicit pick when the account
 * ends or changes, so the next account adopts its own. Waits for the saved choice to be read from the device first. Returns the unsubscribe. */
export function connectLanguageToProfile(): () => void {
  let started = false;
  let disposed = false;
  let unsubscribe: (() => void) | null = null;
  const start = () => {
    if (disposed || started) return;
    started = true;
    const current = useAuthStore.getState().profile;
    if (current) reconcileWithProfile(current);
    unsubscribe = useAuthStore.subscribe((state, previous) => {
      // Signed out, or another account took over: the pick belonged to the one before.
      if (previous.user && state.user?.id !== previous.user.id) useLanguageStore.getState().clearExplicit();
      if (state.profile && state.profile.id !== previous.profile?.id) reconcileWithProfile(state.profile);
    });
  };
  const stopWaiting = useLanguageStore.persist.hasHydrated() ? undefined : useLanguageStore.persist.onFinishHydration(start);
  if (!stopWaiting) start();
  return () => {
    disposed = true;
    stopWaiting?.();
    unsubscribe?.();
  };
}

/** The language the app shows now, whether that runs right to left, and the person's own choice with its setter. */
export function useLanguage() {
  const chosen = useLanguageStore(state => state.language);
  const language = effectiveLanguage(chosen);
  return { language, isRTL: language === 'ur', chosen, setLanguage: chooseLanguage };
}

// True once the saved choice has been read from the device, so a default is never applied over it.
function useLanguageHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useLanguageStore.persist.hasHydrated());
  useEffect(() => (hydrated ? undefined : useLanguageStore.persist.onFinishHydration(() => setHydrated(true))), [hydrated]);
  return hydrated;
}

/** Mounted once at the root: points i18next at the language shown and, when the layout direction must change, sets it
 * and restarts the app, because React Native reads the direction only at start-up. Waits for the saved choice, so a
 * default never overrides it. */
export function useApplyLanguage(): void {
  const { language, isRTL } = useLanguage();
  const hydrated = useLanguageHydrated();

  useEffect(() => {
    if (!hydrated) return;
    i18n.changeLanguage(language).catch((error: unknown) => logger.warn('useApplyLanguage: language change failed', error));
    syncDirection(isRTL).catch((error: unknown) => logger.warn('useApplyLanguage: direction change failed', error));
  }, [hydrated, language, isRTL]);
}

// Sets the layout direction and restarts once if it differs from what is running. If the restart already happened for
// this direction and the app still runs the other way, it stops instead of restarting again.
async function syncDirection(wantRTL: boolean): Promise<void> {
  const wanted = wantRTL ? 'rtl' : 'ltr';
  if (I18nManager.isRTL === wantRTL) {
    await AsyncStorage.removeItem(DIRECTION_RELOAD_KEY);
    return;
  }
  I18nManager.allowRTL(wantRTL);
  I18nManager.forceRTL(wantRTL);
  if ((await AsyncStorage.getItem(DIRECTION_RELOAD_KEY)) === wanted) {
    logger.warn('useApplyLanguage: the layout direction did not change after a restart');
    await AsyncStorage.removeItem(DIRECTION_RELOAD_KEY);
    return;
  }
  await AsyncStorage.setItem(DIRECTION_RELOAD_KEY, wanted);
  // The pick that caused this may still be on its way to the profile; a restart now would cut it off.
  await pendingSaveSettled();
  await reloadAppAsync('Language direction changed');
}
