import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { ADMIN_HOME_ROUTES, ADMIN_TABS } from '../../common/constants/routes';
import { useAuthStore } from '../../state/authStore';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { fetchAdminQueues } from '../services/adminService';
import { AdminDrawerContent, AdminMenuButton } from './AdminMenu';

const mockDispatch = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ dispatch: mockDispatch }),
}));
jest.mock('../services/adminService', () => ({ fetchAdminQueues: jest.fn() }));
const mockQueues = fetchAdminQueues as jest.Mock;

const navigation = { navigate: jest.fn(), closeDrawer: jest.fn() };
const drawer = () =>
  ({ navigation, state: { index: 0, routes: [{ key: 'home', name: ADMIN_TABS.Home }] } }) as unknown as DrawerContentComponentProps;

beforeEach(() => {
  jest.clearAllMocks();
  mockQueues.mockResolvedValue({
    pending_dealer_applications: 2,
    pending_expert_applications: 1,
    open_reports: 4,
    disputed_orders: 1,
    stale_consultations: 0,
  });
});

describe('admin drawer (U8)', () => {
  it('counts what is waiting on its button and opens the drawer', async () => {
    await renderWithQuery(<AdminMenuButton />);
    // 3 applications + 4 reports + 1 dispute.
    await fireEvent.press(await screen.findByRole('button', { name: 'Menu, 8 waiting' }));
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'OPEN_DRAWER' }));
  });

  it('marks the current screen, and closes on the way to another', async () => {
    await renderWithQuery(<AdminDrawerContent {...drawer()} />);
    expect(screen.getByRole('menuitem', { name: 'Overview' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(await screen.findByRole('menuitem', { name: 'Reports, 4 waiting' }));
    expect(navigation.closeDrawer).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith(ADMIN_TABS.Moderation, {
      screen: ADMIN_HOME_ROUTES.Reports,
      params: undefined,
      initial: false,
    });
  });

  it('signs out from the foot of the drawer', async () => {
    const signOut = jest.fn();
    useAuthStore.setState({ signOut });
    await renderWithQuery(<AdminDrawerContent {...drawer()} />);
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalled();
  });
});
