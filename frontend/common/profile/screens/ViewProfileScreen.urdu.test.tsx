import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { DeleteAccountScreen } from './DeleteAccountScreen';
import { ViewProfileScreen } from './ViewProfileScreen';
import { useAuthStore } from '../../../state/authStore';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import type { Profile } from '../../types/profile';

// The two-step row reads the account's factor from Supabase Auth: faked at the service edge, none enrolled.
jest.mock('../../auth/services/mfaService', () => ({
  getVerifiedTotpFactorId: jest.fn(() => Promise.resolve(null)),
  enrollTotp: jest.fn(),
  verifyTotpEnrollment: jest.fn(),
  unenrollTotp: jest.fn(),
  verifySecondFactor: jest.fn(),
}));

const navigation = { navigate: jest.fn() } as unknown as ProfileScreenProps<'ViewProfile'>['navigation'];

const profile = {
  id: 'user-1',
  role: 'buyer',
  full_name: 'Ahmed Khan',
  phone: null,
  avatar_url: null,
  location: null,
  country: null,
  province: null,
  city: null,
  village: null,
  street: null,
  notifications_enabled: true,
} as unknown as Profile;

// D21: the Account tab and the account deletion in Urdu. What the person typed (their email) is shown as it is.
describe('Account screens in Urdu (D21)', () => {
  beforeEach(async () => {
    useAuthStore.setState({ profile, user: { email: 'ahmed@example.com' } as never, role: 'buyer', signOut: jest.fn() });
    await i18n.changeLanguage('ur');
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('shows the profile rows, the invitations and the account settings in Urdu', async () => {
    await renderWithQuery(<ViewProfileScreen navigation={navigation} route={{} as never} />);
    expect(screen.getByText('ای میل')).toBeTruthy();
    expect(screen.getByText('ahmed@example.com')).toBeTruthy();
    expect(screen.getByText('فون نمبر شامل کریں')).toBeTruthy();
    expect(screen.getByText('اپنا مقام شامل کریں')).toBeTruthy();
    expect(screen.getByText('ظاہری شکل')).toBeTruthy();
    expect(screen.getByText('روشن')).toBeTruthy();
    expect(screen.getByText('دو مرحلوں والی تصدیق')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'سائن آؤٹ' })).toBeTruthy();
    expect(await screen.findByText('آف (اختیاری)')).toBeTruthy();
  });

  it('asks for the password in Urdu before deleting the account', async () => {
    await renderWithQuery(<DeleteAccountScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'میرا اکاؤنٹ ختم کریں' }));
    expect(await screen.findByText('تصدیق کے لیے اپنا پاس ورڈ درج کریں')).toBeTruthy();
  });
});
