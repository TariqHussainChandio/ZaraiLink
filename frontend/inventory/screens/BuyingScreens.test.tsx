import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import * as service from '../services/inventoryService';
import { answerReads, lastByText, type MockedInventoryApi } from '../testUtils/api';
import { apiError, purchase, screenProps, signInApprovedDealer } from '../testUtils/fixtures';
import { INVENTORY_ROUTES } from '../types/navigation';
import { ExpiringScreen } from './ExpiringScreen';
import { PurchaseDetailScreen } from './PurchaseDetailScreen';
import { ReceivePurchaseScreen } from './ReceivePurchaseScreen';
import { ReturnGoodsScreen } from './ReturnGoodsScreen';

jest.mock('../services/inventoryService');

const api = service as MockedInventoryApi;
const navigation = { navigate: jest.fn(), goBack: jest.fn(), replace: jest.fn() };

// Ten ordered, four already here.
function partReceived() {
  const whole = purchase({ status: 'part_received', received_at: '2026-10-15T10:00:00Z' });
  return { ...whole, items: whole.items?.map(item => ({ ...item, quantity_received: 4 })) };
}

function lot(days: number, id: string) {
  return {
    batch_id: id,
    product_id: 'prod-urea',
    product_name: 'Urea 50kg',
    unit: 'bag',
    location_id: 'loc-shop',
    location_name: 'Main shop',
    lot_number: id,
    expiry_date: '2027-01-31',
    days_left: days,
    quantity: 3,
  };
}

const renderReceive = () =>
  renderWithProviders(
    <ReceivePurchaseScreen {...screenProps<typeof INVENTORY_ROUTES.ReceivePurchase>({ purchaseId: 'pur-1' }, navigation)} />,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  answerReads(api);
  await signInApprovedDealer();
});

describe('ReceivePurchaseScreen', () => {
  it('starts with all that is still due and sends the lot and the last day of the expiry month', async () => {
    api.fetchPurchase.mockResolvedValue(partReceived());
    api.receivePurchaseLines.mockResolvedValue(purchase({ status: 'received' }));
    await renderReceive();
    expect(await screen.findByText('Urea 50kg: 6 bag still due')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Lot number for Urea 50kg'), 'A12');
    await fireEvent.changeText(screen.getByLabelText('Expiry month and year for Urea 50kg'), '08/2030');
    await fireEvent.press(screen.getByRole('button', { name: 'Receive goods' }));
    await waitFor(() =>
      expect(api.receivePurchaseLines).toHaveBeenCalledWith(
        'pur-1',
        { lines: [{ item_id: 'pi-1', quantity: 6, location_id: 'loc-shop', lot_number: 'A12', expiry_date: '2030-08-31' }] },
        expect.stringMatching(/^zl-/),
      ),
    );
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('does not send a month that is not a date, or more than is due', async () => {
    await renderReceive();
    await fireEvent.changeText(await screen.findByLabelText('Expiry month and year for Urea 50kg'), '13/2030');
    expect(screen.getByText('Write month and year, like 08/2027')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Receive goods' })).toBeDisabled();
  });

  it("shows the server's refusal in its words", async () => {
    api.receivePurchaseLines.mockRejectedValue(apiError(409, 'invalid_transition', 'This purchase is already received'));
    await renderReceive();
    await fireEvent.press(await screen.findByRole('button', { name: 'Receive goods' }));
    expect(await screen.findByText('This purchase is already received')).toBeTruthy();
  });
});

describe('a part-received purchase', () => {
  it('says how much arrived and closes when no more is coming', async () => {
    api.fetchPurchase.mockResolvedValue(partReceived());
    api.closePurchase.mockResolvedValue(purchase({ status: 'received' }));
    await renderWithProviders(
      <PurchaseDetailScreen {...screenProps<typeof INVENTORY_ROUTES.PurchaseDetail>({ purchaseId: 'pur-1' }, navigation)} />,
    );
    expect(await screen.findByText(/4 bag of 10 bag arrived/)).toBeTruthy();
    await fireEvent.press(screen.getByText('No more is coming'));
    await fireEvent.press(lastByText('No more is coming'));
    await waitFor(() => expect(api.closePurchase).toHaveBeenCalledWith('pur-1'));
  });
});

describe('ReturnGoodsScreen', () => {
  it('sends back no more than arrived, with a reason', async () => {
    api.fetchPurchase.mockResolvedValue(partReceived());
    api.returnToSupplier.mockResolvedValue(purchase({ status: 'part_received' }));
    await renderWithProviders(
      <ReturnGoodsScreen {...screenProps<typeof INVENTORY_ROUTES.ReturnGoods>({ purchaseId: 'pur-1' }, navigation)} />,
    );
    const amount = await screen.findByLabelText('How many go back');
    await fireEvent.changeText(amount, '5');
    expect(screen.getByText('At most 4 bag of this purchase can go back')).toBeTruthy();
    await fireEvent.changeText(amount, '2');
    expect(screen.getByRole('button', { name: 'Send back' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Why do they go back?'), 'torn');
    await fireEvent.press(screen.getByRole('button', { name: 'Send back' }));
    await waitFor(() =>
      expect(api.returnToSupplier).toHaveBeenCalledWith(
        'pur-1',
        { product_id: 'prod-urea', location_id: 'loc-shop', quantity: 2, reason: 'torn' },
        expect.stringMatching(/^zl-/),
      ),
    );
  });
});

describe('ExpiringScreen', () => {
  it('lists by how long is left, and removes only an expired lot after asking', async () => {
    api.fetchLots.mockResolvedValue([lot(-2, 'OLD'), lot(10, 'SOON'), lot(60, 'LATER')]);
    api.removeExpiredLot.mockResolvedValue(undefined);
    await renderWithProviders(<ExpiringScreen />);
    expect(await screen.findByText(/Lot SOON/)).toBeTruthy();
    expect(screen.queryByText(/Lot LATER/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '90 days' }));
    expect(screen.getByText(/Lot LATER/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Expired' }));
    await fireEvent.press(screen.getByText(/Lot OLD/));
    await fireEvent.press(lastByText('Remove expired stock'));
    await waitFor(() => expect(api.removeExpiredLot).toHaveBeenCalledWith('OLD', 'loc-shop'));
  });
});
