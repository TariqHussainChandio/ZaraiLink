import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { i18n } from '../../config/i18n';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import * as service from '../services/inventoryService';
import { answerReads, type MockedInventoryApi } from '../testUtils/api';
import { apiError, dashboard, location, screenProps, signInApprovedDealer } from '../testUtils/fixtures';
import { INVENTORY_ROUTES } from '../types/navigation';
import { HomeScreen } from './HomeScreen';

jest.mock('../services/inventoryService');

const api = service as MockedInventoryApi;
const navigate = jest.fn();

async function renderHome() {
  await renderWithProviders(<HomeScreen {...screenProps<typeof INVENTORY_ROUTES.Dashboard>(undefined, { navigate })} />);
}

beforeEach(async () => {
  jest.clearAllMocks();
  answerReads(api);
  await signInApprovedDealer();
});

describe('HomeScreen (D30)', () => {
  it('offers the four actions, named for what happened', async () => {
    await renderHome();
    for (const [label, operation] of [
      ['I sold', 'out'],
      ['Goods came', 'in'],
    ]) {
      await fireEvent.press(await screen.findByRole('button', { name: label }));
      expect(navigate).toHaveBeenLastCalledWith(INVENTORY_ROUTES.Operation, { operation });
    }
    await fireEvent.press(await screen.findByRole('button', { name: 'Move goods' }));
    expect(navigate).toHaveBeenLastCalledWith(INVENTORY_ROUTES.Send);
    await fireEvent.press(screen.getByRole('button', { name: 'Count goods' }));
    expect(navigate).toHaveBeenLastCalledWith(INVENTORY_ROUTES.Count);
  });

  it('says when a load is on the way and opens it', async () => {
    api.fetchTransfers.mockResolvedValue([
      {
        id: 't1',
        from_location_id: 'loc-godown',
        to_location_id: 'loc-shop',
        status: 'sent',
        sent_at: '2026-12-28T05:00:00+00:00',
        lines: [{ product_id: 'prod-urea', quantity_sent: 50 }],
      },
    ]);
    await renderHome();
    expect(await screen.findByText('1 load on the way')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Receive goods' }));
    expect(navigate).toHaveBeenLastCalledWith(INVENTORY_ROUTES.OnTheWay);
  });

  it('has nothing to move between with one place', async () => {
    api.fetchLocations.mockResolvedValue([location()]);
    await renderHome();
    await screen.findByText('Running low');
    expect(screen.queryByRole('button', { name: 'Move goods' })).toBeNull();
  });

  it('lists what is running low in words and opens it', async () => {
    await renderHome();
    await fireEvent.press(await screen.findByRole('button', { name: /^DAP 50kg, Low stock, Only 2 bag left/ }));
    expect(navigate).toHaveBeenCalledWith(INVENTORY_ROUTES.ProductDetail, { productId: 'prod-dap' });
  });

  it('says when nothing is low', async () => {
    api.fetchDashboard.mockResolvedValue(dashboard({ alerts: [] }));
    await renderHome();
    expect(await screen.findByText('Nothing is running low.')).toBeTruthy();
  });

  it('keeps the actions when the server cannot be read', async () => {
    api.fetchDashboard.mockRejectedValue(apiError(503, 'service_unavailable', 'down'));
    await renderHome();
    expect(await screen.findByText("Couldn't load your inventory")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I sold' })).toBeTruthy();
  });

  it('shows a failed marketplace dispatch and retries it', async () => {
    api.fetchDashboard.mockResolvedValue(dashboard({ sync_failures: 1 }));
    api.retrySync.mockResolvedValue({ applied: 1 } as never);
    await renderHome();
    await fireEvent.press(await screen.findByText('Retry failed dispatches'));
    await waitFor(() => expect(api.retrySync).toHaveBeenCalled());
  });

  it('asks in Urdu', async () => {
    await act(() => i18n.changeLanguage('ur'));
    await renderHome();
    expect(await screen.findByRole('button', { name: 'مال بیچا' })).toBeTruthy();
    expect(screen.getByText('آج کیا ہوا؟')).toBeTruthy();
    await act(() => i18n.changeLanguage('en'));
  });
});
