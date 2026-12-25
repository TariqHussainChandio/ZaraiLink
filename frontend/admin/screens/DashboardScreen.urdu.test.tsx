import React, { act } from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { AdminDashboardScreen } from './DashboardScreen';
import { fetchAdminQueues, fetchPlatformStats } from '../services/adminService';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const { useEffect } = jest.requireActual('react');
  return {
    ...actual,
    useFocusEffect: (effect: () => void) =>
      useEffect(() => {
        effect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []),
  };
});

jest.mock('../services/adminService', () => ({
  fetchPlatformStats: jest.fn(),
  fetchAdminQueues: jest.fn(),
}));

const navigation = { navigate: jest.fn(), getParent: () => ({ navigate: jest.fn() }) } as unknown as AdminScreenProps<'Dashboard'>['navigation'];

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  (fetchPlatformStats as jest.Mock).mockResolvedValue({
    totalUsers: 120,
    usersByRole: { farmer: 60, buyer: 30, dealer: 20, expert: 10 },
    totalListings: 55,
    totalOrders: 33,
  });
  (fetchAdminQueues as jest.Mock).mockResolvedValue({
    pending_dealer_applications: 3,
    pending_expert_applications: 1,
    open_reports: 2,
    disputed_orders: 0,
    stale_consultations: 0,
  });
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('AdminDashboardScreen in Urdu (D21)', () => {
  it('shows the queues and the platform figures in Urdu, with Western digits', async () => {
    await renderWithQuery(<AdminDashboardScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByText('آپ کی توجہ درکار')).toBeTruthy();
    expect(screen.getByText('منتظر درخواستیں')).toBeTruthy();
    expect(screen.getByLabelText('منتظر درخواستیں: 4 منتظر')).toBeTruthy();
    expect(screen.getByLabelText('متنازع آرڈرز: کوئی متنازع نہیں')).toBeTruthy();
    expect(await screen.findByText('پلیٹ فارم')).toBeTruthy();
    expect(screen.getByText('کردار کے لحاظ سے صارفین')).toBeTruthy();
    // The role words come from the shared vocabulary, translated once there.
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.queryByText('Needs you')).toBeNull();
  });
});
