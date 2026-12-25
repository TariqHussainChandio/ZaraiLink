import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';
import { i18n } from '../config/i18n';
import { useAuthStore } from '../state/authStore';
import { useLanguageStore } from '../state/languageStore';
import { connectLanguageToProfile, setLanguageSaver, useApplyLanguage, useLanguage } from './useLanguage';

// D21: the Urdu preview flag on.
jest.mock('../config/env', () => ({ ENV: { ...jest.requireActual('../config/env').ENV, urduPreview: true } }));
jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));

const reload = reloadAppAsync as jest.Mock;
let forceRTL: jest.SpyInstance;

beforeEach(async () => {
  reload.mockClear();
  forceRTL = jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined);
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined);
  await AsyncStorage.clear();
  useLanguageStore.setState({ language: 'en', explicit: false });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useLanguage', () => {
  it('shows the chosen language and runs Urdu right to left', async () => {
    useLanguageStore.setState({ language: 'ur' });
    const { result } = await renderHook(() => useLanguage());
    expect(result.current).toMatchObject({ language: 'ur', isRTL: true, chosen: 'ur' });
  });
});

describe('setLanguage and the profile (D21, preferred_language)', () => {
  const saver = jest.fn(() => Promise.resolve());

  beforeEach(() => {
    saver.mockClear();
    setLanguageSaver(saver);
  });

  afterEach(() => {
    setLanguageSaver(null);
    useAuthStore.setState({ status: 'unauthenticated' });
  });

  it('keeps the choice on the device and saves it to the profile of a signed-in person', async () => {
    useAuthStore.setState({ status: 'authenticated' });
    const { result } = await renderHook(() => useLanguage());
    result.current.setLanguage('ur');
    expect(useLanguageStore.getState().language).toBe('ur');
    expect(saver).toHaveBeenCalledWith('ur');
  });

  it('keeps the choice of a guest on the device only', async () => {
    useAuthStore.setState({ status: 'unauthenticated' });
    const { result } = await renderHook(() => useLanguage());
    result.current.setLanguage('ur');
    expect(useLanguageStore.getState().language).toBe('ur');
    expect(saver).not.toHaveBeenCalled();
  });
});

describe('useApplyLanguage', () => {
  it('points i18next at Urdu, sets right to left and restarts once', async () => {
    useLanguageStore.setState({ language: 'ur' });
    await renderHook(() => useApplyLanguage());
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(i18n.language).toBe('ur');
    expect(forceRTL).toHaveBeenCalledWith(true);
    expect(await AsyncStorage.getItem('zarailink-direction-reload')).toBe('rtl');
  });

  it('does not restart again when a restart for that direction already happened', async () => {
    await AsyncStorage.setItem('zarailink-direction-reload', 'rtl');
    useLanguageStore.setState({ language: 'ur' });
    await renderHook(() => useApplyLanguage());
    await waitFor(() => expect(forceRTL).toHaveBeenCalledWith(true));
    await waitFor(async () => expect(await AsyncStorage.getItem('zarailink-direction-reload')).toBeNull());
    expect(reload).not.toHaveBeenCalled();
  });

  it('leaves an English, left-to-right app alone', async () => {
    await renderHook(() => useApplyLanguage());
    await waitFor(() => expect(i18n.language).toBe('en'));
    expect(forceRTL).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('the restart waits for the profile save (C3 verification, race)', () => {
  afterEach(() => {
    setLanguageSaver(null);
    useAuthStore.setState({ status: 'unauthenticated' });
  });

  it('does not restart until the save of the new language has finished', async () => {
    let finish: () => void = () => undefined;
    setLanguageSaver(jest.fn(() => new Promise<void>(resolve => (finish = resolve))));
    useAuthStore.setState({ status: 'authenticated' });
    const { result } = await renderHook(() => {
      useApplyLanguage();
      return useLanguage();
    });
    await act(async () => result.current.setLanguage('ur'));
    await waitFor(() => expect(forceRTL).toHaveBeenCalledWith(true));
    expect(reload).not.toHaveBeenCalled();
    await act(async () => finish());
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it('restarts anyway once a save has hung for 3 seconds', async () => {
    setLanguageSaver(jest.fn(() => new Promise<void>(() => undefined)));
    useAuthStore.setState({ status: 'authenticated' });
    const { result } = await renderHook(() => {
      useApplyLanguage();
      return useLanguage();
    });
    await act(async () => result.current.setLanguage('ur'));
    await waitFor(() => expect(forceRTL).toHaveBeenCalledWith(true));
    expect(reload).not.toHaveBeenCalled();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 5000 });
  }, 10000);
});

describe('the language and profiles.preferred_language (C3 verification, round trip)', () => {
  const saver = jest.fn(() => Promise.resolve());
  const profile = (id: string, preferred_language: 'en' | 'ur') => ({ id, preferred_language }) as never;
  let disconnect: () => void = () => undefined;

  beforeEach(() => {
    saver.mockClear();
    setLanguageSaver(saver);
    useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
    disconnect = connectLanguageToProfile();
  });

  afterEach(() => {
    disconnect();
    setLanguageSaver(null);
    useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
  });

  it('adopts the profile language on a new phone where nothing was picked', async () => {
    useLanguageStore.setState({ language: 'en', explicit: false });
    useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'ur'), status: 'authenticated' });
    expect(useLanguageStore.getState()).toMatchObject({ language: 'ur', explicit: false });
    expect(saver).not.toHaveBeenCalled();
  });

  it('keeps a language picked on this device and saves it to the profile', async () => {
    useLanguageStore.setState({ language: 'ur', explicit: true });
    useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'en'), status: 'authenticated' });
    expect(useLanguageStore.getState().language).toBe('ur');
    expect(saver).toHaveBeenCalledWith('ur');
  });

  it('forgets the pick when the account ends, so the next account adopts its own', async () => {
    useLanguageStore.setState({ language: 'ur', explicit: true });
    useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'ur'), status: 'authenticated' });
    useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
    expect(useLanguageStore.getState().explicit).toBe(false);
    useAuthStore.setState({ user: { id: 'u2' } as never, profile: profile('u2', 'en'), status: 'authenticated' });
    expect(useLanguageStore.getState().language).toBe('en');
    expect(saver).not.toHaveBeenCalled();
  });
});
