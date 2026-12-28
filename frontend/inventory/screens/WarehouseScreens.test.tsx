import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import * as service from '../services/inventoryService';
import { answerReads, type MockedInventoryApi } from '../testUtils/api';
import { location, product, screenProps, signInApprovedDealer } from '../testUtils/fixtures';
import { INVENTORY_ROUTES } from '../types/navigation';
import { LocationDetailScreen } from './LocationDetailScreen';
import { StockGridScreen } from './StockGridScreen';

jest.mock('../services/inventoryService');

const api = service as MockedInventoryApi;
const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const godown = location({
  id: 'loc-godown',
  name: 'Back godown',
  is_default: false,
  city: 'Sukkur',
  keeper_name: 'Akram',
  keeper_phone: '0300 0000000',
  capacity: 800,
});
const urea = product({
  total_quantity: 288,
  cost_price: 100,
  stock: [
    { location_id: 'loc-shop', quantity: 18 },
    { location_id: 'loc-godown', quantity: 270 },
  ],
  minimums: [{ location_id: 'loc-shop', min_quantity: 50 }],
});

beforeEach(async () => {
  jest.clearAllMocks();
  answerReads(api);
  api.fetchLocations.mockResolvedValue([location(), godown]);
  api.fetchProducts.mockResolvedValue([urea]);
  await signInApprovedDealer();
});

describe('LocationDetailScreen (D30 W3)', () => {
  const render = () =>
    renderWithProviders(
      <LocationDetailScreen {...screenProps<typeof INVENTORY_ROUTES.LocationDetail>({ locationId: 'loc-godown' }, navigation)} />,
    );

  it('says who keeps the place and what its goods are worth, and moves from it', async () => {
    await render();
    expect(await screen.findByText('In charge: Akram · 0300 0000000')).toBeTruthy();
    expect(screen.getByText('Holds about 800')).toBeTruthy();
    expect(screen.getByLabelText('Stock value at cost: Rs 27,000')).toBeTruthy();
    await fireEvent.press(screen.getByText('Move goods from here'));
    expect(navigation.navigate).toHaveBeenCalledWith(INVENTORY_ROUTES.Send, {
      fromLocationId: 'loc-godown',
    });
  });

  it('sets a product’s lowest level for this place', async () => {
    api.setMinimum.mockResolvedValue(urea);
    await render();
    await fireEvent.press(await screen.findByText('No lowest level set'));
    await fireEvent.changeText(screen.getByLabelText('Lowest level (bag)'), '50');
    await fireEvent.press(screen.getByText('Save lowest level'));
    await waitFor(() => expect(api.setMinimum).toHaveBeenCalledWith('prod-urea', 'loc-godown', 50));
  });
});

describe('StockGridScreen (D30 W3)', () => {
  const render = () =>
    renderWithProviders(<StockGridScreen {...screenProps<typeof INVENTORY_ROUTES.StockGrid>(undefined, navigation)} />);

  it('shows each place and a total that adds them up, marking the short box', async () => {
    await render();
    expect(await screen.findByLabelText('Urea 50kg, Main shop, 18 bag, low')).toBeTruthy();
    expect(screen.getByLabelText('Urea 50kg, Back godown, 270 bag')).toBeTruthy();
    expect(screen.getByLabelText('Urea 50kg, Total, 288 bag')).toBeTruthy();
  });

  it('counts the goods of the tapped box', async () => {
    await render();
    await fireEvent.press(await screen.findByLabelText('Urea 50kg, Back godown, 270 bag'));
    await fireEvent.press(screen.getByText('Count goods here'));
    expect(navigation.navigate).toHaveBeenCalledWith(INVENTORY_ROUTES.Operation, {
      operation: 'adjust',
      productId: 'prod-urea',
      fromLocationId: 'loc-godown',
    });
  });
});
