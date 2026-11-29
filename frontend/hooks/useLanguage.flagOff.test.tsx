jest.mock('../services/supabase/client', () => {
  const { makeSupabaseMock } = jest.requireActual('../testUtils/supabaseMock');
  return { supabase: makeSupabaseMock({ session: { access_token: 'token-1', user: { id: 'user-1' } } }) };
});
// D21: the Urdu preview flag off, as every build without EXPO_PUBLIC_URDU_PREVIEW=1 has it.
jest.mock('../config/env', () => ({ ENV: { ...jest.requireActual('../config/env').ENV, urduPreview: false } }));
jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';
import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';
import { i18n } from '../config/i18n';
import { apiFetch } from '../services/api/client';
import { useAuthStore } from '../state/authStore';
import { useLanguageStore } from '../state/languageStore';
import { connectLanguageToProfile, setLanguageSaver, useApplyLanguage, useLanguage } from './useLanguage';

const reload = reloadAppAsync as jest.Mock;

beforeEach(async () => {
  reload.mockClear();
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined);
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined);
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  setLanguageSaver(null);
  useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
});

describe('with the Urdu preview flag off (D21)', () => {
  it('stays English and left to right with a saved Urdu choice, and asks the API in English', async () => {
    useLanguageStore.setState({ language: 'ur', explicit: true });
    const { result } = await renderHook(() => {
      useApplyLanguage();
      return useLanguage();
    });
    expect(result.current).toMatchObject({ language: 'en', isRTL: false });
    await waitFor(() => expect(i18n.language).toBe('en'));
    expect(I18nManager.forceRTL).not.toHaveBeenCalledWith(true);
    expect(reload).not.toHaveBeenCalled();

    const fetchMock = jest.fn(() => Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: () => Promise.resolve({}) }));
    globalThis.fetch = fetchMock as never;
    await apiFetch('/api/v1/thing');
    const init = (fetchMock.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1];
    expect(init.headers['Accept-Language']).toBe('en');
  });

  it('neither adopts nor saves the profile language', async () => {
    const saver = jest.fn(() => Promise.resolve());
    setLanguageSaver(saver);
    useLanguageStore.setState({ language: 'en', explicit: false });
    const disconnect = connectLanguageToProfile();
    useAuthStore.setState({ user: { id: 'u1' } as never, profile: { id: 'u1', preferred_language: 'ur' } as never, status: 'authenticated' });
    expect(useLanguageStore.getState().language).toBe('en');
    useLanguageStore.setState({ explicit: true, language: 'ur' });
    useAuthStore.setState({ user: { id: 'u2' } as never, profile: { id: 'u2', preferred_language: 'en' } as never });
    expect(saver).not.toHaveBeenCalled();
    disconnect();
  });
});
