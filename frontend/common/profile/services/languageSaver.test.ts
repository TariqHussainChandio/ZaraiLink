import { act, renderHook } from '@testing-library/react-native';
import { connectLanguageToProfile, useLanguage } from '../../../hooks/useLanguage';
import { apiFetch } from '../../../services/api/client';
import { useAuthStore } from '../../../state/authStore';
import { useLanguageStore } from '../../../state/languageStore';
import { registerProfileLanguageSaver } from '../index';

// D21: the Urdu preview flag on, as on a device where Urdu is offered.
jest.mock('../../../config/env', () => ({
  ENV: { ...jest.requireActual('../../../config/env').ENV, urduPreview: true },
}));
jest.mock('../../../services/api/client');
jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;
const profile = (id: string, preferred_language: 'en' | 'ur') => ({ id, preferred_language }) as never;
const patched = (language: 'en' | 'ur') => ['/api/v1/profile', { method: 'PATCH', body: { preferred_language: language } }];

let teardown: () => void = () => undefined;

// Started in the order App.tsx starts them: the saver first, then the language's connection to the profile.
beforeEach(() => {
  mockApiFetch.mockReset();
  mockApiFetch.mockResolvedValue(undefined);
  useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
  useLanguageStore.setState({ language: 'en', explicit: false });
  const unregister = registerProfileLanguageSaver();
  const disconnect = connectLanguageToProfile();
  teardown = () => {
    disconnect();
    unregister();
  };
});

afterEach(() => {
  teardown();
  useAuthStore.setState({ user: null, profile: null, status: 'unauthenticated' });
});

describe('registerProfileLanguageSaver (D21, preferred_language)', () => {
  it('pushes a language picked on the device before sign-in to the profile at sign-in', async () => {
    const { result } = await renderHook(() => useLanguage());
    await act(async () => result.current.setLanguage('ur'));
    // A guest: the pick stays on the device.
    expect(mockApiFetch).not.toHaveBeenCalled();

    await act(async () => {
      useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'en'), status: 'authenticated' });
    });
    expect(mockApiFetch.mock.calls).toEqual([patched('ur')]);
  });

  it('saves a signed-in person\'s later choice without the settings screen mounted', async () => {
    await act(async () => {
      useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'en'), status: 'authenticated' });
    });
    const { result } = await renderHook(() => useLanguage());
    await act(async () => result.current.setLanguage('ur'));
    expect(mockApiFetch.mock.calls).toEqual([patched('ur')]);
  });

  it('sends nothing once unregistered', async () => {
    teardown();
    teardown = () => undefined;
    useAuthStore.setState({ user: { id: 'u1' } as never, profile: profile('u1', 'en'), status: 'authenticated' });
    const { result } = await renderHook(() => useLanguage());
    await act(async () => result.current.setLanguage('ur'));
    expect(mockApiFetch).not.toHaveBeenCalled();
  });
});
