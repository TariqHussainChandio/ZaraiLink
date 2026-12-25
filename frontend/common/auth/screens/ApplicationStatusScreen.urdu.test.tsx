import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { ApplicationStatusScreen } from './ApplicationStatusScreen';
import { useAuthStore } from '../../../state/authStore';
import type { Profile } from '../../types/profile';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('../../../hooks/realtime/useRealtimeNotifications', () => ({ useRealtimeNotifications: jest.fn() }));

function signedInAs(overrides: Partial<Profile>) {
  const profile = {
    id: 'user-1',
    role: 'expert',
    full_name: 'Expert Test',
    account_status: 'pending',
    account_status_reason: null,
    application_submitted_at: null,
    ...overrides,
  } as Profile;
  useAuthStore.setState({
    user: { id: profile.id } as never,
    profile,
    role: profile.role,
    status: 'awaitingApproval',
    refreshProfile: jest.fn(() => Promise.resolve()),
    signOut: jest.fn(() => Promise.resolve()),
  });
}

// D21: the one screen a pending or rejected applicant sees, in Urdu. The administrator's reason is their own words and
// is shown as written.
describe('ApplicationStatusScreen in Urdu (D21)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ur');
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('leads an expert with nothing sent to the application, in Urdu', async () => {
    signedInAs({});
    await renderWithQuery(<ApplicationStatusScreen />);
    expect(screen.getByText('اپنی ماہر کی درخواست مکمل کریں')).toBeTruthy();
    expect(screen.getByText('اپنی درخواست مکمل کریں')).toBeTruthy();
    expect(screen.getByText('سائن آؤٹ')).toBeTruthy();
  });

  it('shows a rejection in Urdu and the administrator\'s reason as they wrote it', async () => {
    signedInAs({ account_status: 'rejected', account_status_reason: 'The licence photo is blurred.' });
    await renderWithQuery(<ApplicationStatusScreen />);
    expect(screen.getByText('منظور نہیں ہوا۔ ایڈمنسٹریٹر کی بتائی ہوئی وجہ')).toBeTruthy();
    expect(screen.getByText('The licence photo is blurred.')).toBeTruthy();
    expect(screen.getByText('درست کر کے دوبارہ بھیجیں')).toBeTruthy();
  });
});
