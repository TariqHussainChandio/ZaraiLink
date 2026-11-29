import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { SettingsScreen } from './SettingsScreen';
import { useAuthStore } from '../../../state/authStore';
import { useLanguageStore } from '../../../state/languageStore';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import type { Profile } from '../../types/profile';

// D21: the Urdu preview flag on, as a build with EXPO_PUBLIC_URDU_PREVIEW=1 has it.
jest.mock('../../../config/env', () => ({
  ENV: { ...jest.requireActual('../../../config/env').ENV, urduPreview: true },
}));
// The restart that a direction change triggers is the app's own native reload; it is not under test here.
jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('../../auth/services/mfaService', () => ({
  getVerifiedTotpFactorId: jest.fn(() => Promise.resolve(null)),
  enrollTotp: jest.fn(),
  verifyTotpEnrollment: jest.fn(),
  unenrollTotp: jest.fn(),
  verifySecondFactor: jest.fn(),
}));

const navigation = { navigate: jest.fn() } as unknown as ProfileScreenProps<'Settings'>['navigation'];

beforeEach(() => {
  useAuthStore.setState({ signOut: jest.fn(), profile: { notifications_enabled: true } as Profile, role: 'farmer' });
  useLanguageStore.setState({ language: 'en' });
});

afterEach(() => {
  useAuthStore.setState({ role: null });
});

describe('SettingsScreen with the Urdu preview on (D21)', () => {
  it.each(['farmer', 'buyer', 'dealer', 'expert', 'admin'] as const)(
    'offers the %s English or Urdu in the Appearance tile, each named in itself',
    async role => {
      useAuthStore.setState({ role });
      await renderWithQuery(<SettingsScreen navigation={navigation} route={{} as never} />);
      expect(screen.getByText('Appearance')).toBeTruthy();
      expect(screen.getByText('Language')).toBeTruthy();
      expect(screen.getByText('English')).toBeTruthy();
      expect(screen.getByText('اردو')).toBeTruthy();
      expect(screen.getByText('The app restarts to change the layout.')).toBeTruthy();
    },
  );

  it('saves the chosen language', async () => {
    await renderWithQuery(<SettingsScreen navigation={navigation} route={{} as never} />);
    await fireEvent.press(screen.getByText('اردو'));
    expect(useLanguageStore.getState().language).toBe('ur');
    await fireEvent.press(screen.getByText('English'));
    expect(useLanguageStore.getState().language).toBe('en');
  });
});
