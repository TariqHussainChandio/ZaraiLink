import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import { Availability } from '../components/Availability';
import { DispatchFrom } from '../components/DispatchFrom';
import * as service from '../services/inventoryService';
import { answerReads, lastByText, type MockedInventoryApi } from '../testUtils/api';
import { godown, location, product, screenProps, signInApprovedDealer } from '../testUtils/fixtures';
import type { StockCount, Transfer } from '../types/inventory';
import { INVENTORY_ROUTES } from '../types/navigation';
import { CountScreen } from './CountScreen';
import { ReceiveScreen } from './ReceiveScreen';
import { SendGoodsScreen } from './SendGoodsScreen';

jest.mock('../services/inventoryService');

const api = service as MockedInventoryApi;
const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const urea = product({
  stock: [
    { location_id: 'loc-shop', quantity: 20 },
    { location_id: 'loc-godown', quantity: 100 },
  ],
  total_quantity: 120,
});
const load: Transfer = {
  id: 't1',
  from_location_id: 'loc-godown',
  to_location_id: 'loc-shop',
  status: 'sent',
  sent_at: '2026-12-28T05:00:00+00:00',
  lines: [{ product_id: 'prod-urea', quantity_sent: 50 }],
};
const count = (counted: number | null): StockCount => ({
  id: 'c1',
  location_id: 'loc-godown',
  status: 'open',
  started_at: '2026-12-28T05:00:00+00:00',
  lines: [{ product_id: 'prod-urea', counted, expected: counted === null ? null : 100 }],
});

beforeEach(async () => {
  jest.clearAllMocks();
  answerReads(api);
  api.fetchLocations.mockResolvedValue([location(), godown()]);
  api.fetchProducts.mockResolvedValue([urea]);
  await signInApprovedDealer();
});

describe('SendGoodsScreen (D30 W4)', () => {
  it('sends the goods, says they are on the way and can call them back', async () => {
    api.sendGoods.mockResolvedValue(load);
    api.cancelTransfer.mockResolvedValue({ ...load, status: 'cancelled' });
    await renderWithProviders(
      <SendGoodsScreen
        {...screenProps<typeof INVENTORY_ROUTES.Send>({ productId: 'prod-urea', fromLocationId: 'loc-godown' }, navigation)}
      />,
    );
    await fireEvent.changeText(await screen.findByLabelText('How many Urea 50kg?'), '101');
    expect(screen.getByText('You do not have that many here.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send goods' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('How many Urea 50kg?'), '50');
    await fireEvent.press(screen.getByRole('button', { name: 'Send goods' }));
    await waitFor(() =>
      expect(api.sendGoods).toHaveBeenCalledWith(
        {
          from_location_id: 'loc-godown',
          to_location_id: 'loc-shop',
          lines: [{ product_id: 'prod-urea', quantity: 50 }],
          vehicle: null,
        },
        expect.any(String),
      ),
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Made a mistake? Undo' }));
    await waitFor(() => expect(api.cancelTransfer).toHaveBeenCalledWith('t1'));
    expect(await screen.findByText('Undone')).toBeTruthy();
  });
});

describe('ReceiveScreen (D30 W4)', () => {
  it('asks why when goods are short, then records what arrived', async () => {
    api.fetchTransfer.mockResolvedValue(load);
    api.receiveTransfer.mockResolvedValue({ ...load, status: 'received' });
    await renderWithProviders(
      <ReceiveScreen {...screenProps<typeof INVENTORY_ROUTES.Receive>({ transferId: 't1' }, navigation)} />,
    );
    await fireEvent.changeText(await screen.findByLabelText('Urea 50kg (sent 50 bag)'), '48');
    expect(screen.getByText('2 bag of Urea 50kg will be recorded as a loss.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Receive goods' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Why are they short?'), '2 bags torn');
    await fireEvent.press(screen.getByRole('button', { name: 'Receive goods' }));
    await waitFor(() =>
      expect(api.receiveTransfer).toHaveBeenCalledWith('t1', {
        lines: [{ product_id: 'prod-urea', quantity: 48 }],
        shortage_reason: '2 bags torn',
      }),
    );
    expect(await screen.findByText('The goods are now in Main shop.')).toBeTruthy();
  });
});

describe('CountScreen (D30 W4)', () => {
  it('saves what was counted, shows the difference and posts only after asking', async () => {
    api.startCount.mockResolvedValue(count(null));
    api.saveCountLine.mockResolvedValue(count(97));
    api.postCount.mockResolvedValue({ corrected: 1 });
    await renderWithProviders(
      <CountScreen {...screenProps<typeof INVENTORY_ROUTES.Count>({ locationId: 'loc-godown' }, navigation)} />,
    );
    expect(await screen.findByText('Records say 100 bag')).toBeTruthy();
    const field = screen.getByLabelText('Urea 50kg counted');
    await fireEvent.changeText(field, '97');
    await fireEvent(field, 'endEditing');
    await waitFor(() => expect(api.saveCountLine).toHaveBeenCalledWith('c1', 'prod-urea', 97));
    expect(screen.getByText('3 bag short')).toBeTruthy();
    expect(api.postCount).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Look over and post' }));
    expect(await screen.findByText('Urea 50kg: 3 bag short')).toBeTruthy();
    await fireEvent.press(lastByText('Post the count'));
    await waitFor(() => expect(api.postCount).toHaveBeenCalledWith('c1'));
    expect(await screen.findByText('1 product was corrected.')).toBeTruthy();
  });
});

describe('Availability (D30 W4)', () => {
  it('shows what orders keep and what is on the way', async () => {
    api.fetchReservations.mockResolvedValue([
      { product_id: 'prod-urea', order_id: 'o1', order_number: 1042, status: 'ready', quantity: 12 },
    ]);
    api.fetchTransfers.mockResolvedValue([load]);
    await renderWithProviders(<Availability product={urea} />);
    expect(await screen.findByText('Order ZL-1042')).toBeTruthy();
    expect(screen.getByText('108 bag')).toBeTruthy();
    expect(screen.getByText('50 bag')).toBeTruthy();
  });
});

describe('DispatchFrom (D30 W4)', () => {
  const place = (id: string, name: string, available: number, isDefault: boolean) => ({
    location_id: id,
    name,
    is_default: isDefault,
    enough: available >= 12,
    lines: [{ product_id: 'prod-urea', name: 'Urea', unit: 'bag', needed: 12, available }],
  });

  it('suggests a place with enough and lets the dealer choose', async () => {
    api.fetchDispatchSources.mockResolvedValue([place('g', 'Godown', 270, false), place('s', 'Shop', 6, true)]);
    const onChange = jest.fn();
    await renderWithProviders(<DispatchFrom orderId="o1" value={undefined} onChange={onChange} />);
    expect(await screen.findByText('Send from')).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith('g');
    await fireEvent.press(screen.getByRole('button', { name: 'Shop, Urea: 6 bag here, needs 12 bag, Not enough here' }));
    expect(onChange).toHaveBeenLastCalledWith('s');
  });

  it('asks nothing of a dealer with one place', async () => {
    api.fetchDispatchSources.mockResolvedValue([place('s', 'Shop', 20, true)]);
    await renderWithProviders(<DispatchFrom orderId="o1" value={undefined} onChange={jest.fn()} />);
    await waitFor(() => expect(api.fetchDispatchSources).toHaveBeenCalled());
    expect(screen.queryByText('Send from')).toBeNull();
  });
});
