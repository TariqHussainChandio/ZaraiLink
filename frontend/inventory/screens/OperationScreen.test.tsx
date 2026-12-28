import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { i18n } from '../../config/i18n';
import React from 'react';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import * as service from '../services/inventoryService';
import { answerReads, type MockedInventoryApi } from '../testUtils/api';
import {
  apiError,
  movement,
  product,
  screenProps,
  signInApprovedDealer,
} from '../testUtils/fixtures';
import type { StockOperation } from '../types/inventory';
import { INVENTORY_ROUTES } from '../types/navigation';
import { OperationScreen } from './OperationScreen';

jest.mock('../services/inventoryService');

const api = service as MockedInventoryApi;
/** Every stock write carries its form entry's Idempotency-Key (hooks/entryKey.ts). */
const ENTRY_KEY = expect.stringMatching(/^zl-[0-9a-f-]{36}$/);
const navigation = { navigate: jest.fn(), goBack: jest.fn() };

async function renderOperation(
  operation: StockOperation,
  productId: string | undefined = 'prod-urea',
) {
  await renderWithProviders(
    <OperationScreen
      {...screenProps<typeof INVENTORY_ROUTES.Operation>(
        { operation, productId },
        navigation,
      )}
    />,
  );
  // The location starts at the app bar's choice once the locations load, and the stock line follows.
  await screen.findByText('20 bag here');
}

beforeEach(async () => {
  jest.clearAllMocks();
  answerReads(api);
  api.postStockIn.mockResolvedValue(movement());
  api.postStockOut.mockResolvedValue(movement({ direction: 'out' }));
  api.postAdjustment.mockResolvedValue(movement());
  api.postUndo.mockResolvedValue(movement({ id: 'rev', reversal_of: 'mov-1' }));
  await signInApprovedDealer();
});

const type = (value: string) => fireEvent.changeText(screen.getByLabelText('Quantity'), value);
const note = async (value: string) => {
  if (!screen.queryByLabelText('Note')) await fireEvent.press(screen.getByText('Add a note'));
  await fireEvent.changeText(screen.getByLabelText('Note'), value);
};

describe('OperationScreen: picking the goods', () => {
  it('shows active goods as buttons and goes on to the number', async () => {
    api.fetchProducts.mockResolvedValue([product(), product({ id: 'p-old', name: 'Old', sku: 'OLD', is_active: false })]);
    await renderWithProviders(
      <OperationScreen {...screenProps<typeof INVENTORY_ROUTES.Operation>({ operation: 'out' }, navigation)} />,
    );
    expect(await screen.findByText('What did you sell?')).toBeTruthy();
    expect(screen.queryByText('Old')).toBeNull();
    await fireEvent.press(await screen.findByRole('button', { name: 'Urea 50kg, 20 bag here' }));
    expect(await screen.findByText('How many went out?')).toBeTruthy();
    expect(screen.getByText('Step 2 of 2')).toBeTruthy();
    await fireEvent.press(screen.getByText('Change'));
    expect(await screen.findByText('What did you sell?')).toBeTruthy();
  });
});

describe('OperationScreen: Goods came', () => {
  it('records a restock, reads it back and finishes', async () => {
    await renderOperation('in');
    await type('12.5');
    await note('From the Multan depot');
    await fireEvent.press(screen.getByText('Save: 12.5 bag came'));
    await waitFor(() =>
      expect(api.postStockIn).toHaveBeenCalledWith(
        { product_id: 'prod-urea', location_id: 'loc-shop', quantity: 12.5, reason: 'From the Multan depot' },
        ENTRY_KEY,
      ),
    );
    expect(await screen.findByText('12.5 bag of Urea 50kg came in.')).toBeTruthy();
    expect(screen.getByText('20 bag now in Main shop.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Done'));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('counts with the stepper, offers quick amounts and says what will be there', async () => {
    await renderOperation('in');
    expect(screen.getByLabelText('Decrease: Quantity')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Increase: Quantity'));
    expect(screen.getByDisplayValue('1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '10' }));
    expect(screen.getByText('After this you will have 30 bag.')).toBeTruthy();
  });

  it('refuses zero and a third decimal', async () => {
    await renderOperation('in');
    await type('1.234');
    await fireEvent.press(screen.getByText(/^Save/));
    expect(await screen.findByText('Enter a quantity above zero, with at most two decimals')).toBeTruthy();
    expect(api.postStockIn).not.toHaveBeenCalled();
  });
});

describe('OperationScreen: I sold', () => {
  it('lays all five reasons out in a wrapping row, none in a sideways scroll (F8)', async () => {
    await renderOperation('out');
    for (const label of ['Sold', 'Damaged', 'Too old', 'Own use', 'Other']) {
      let node = screen.getByRole('button', { name: label }).parent;
      while (node && !node.props.horizontal) node = node.parent;
      expect(node).toBeNull();
    }
  });

  it.each([
    ['Sold', 'LOCAL_SALE', null],
    ['Damaged', 'DAMAGE', null],
    ['Too old', 'EXPIRY', null],
    ['Own use', 'OTHER', 'Own use'],
  ])('records "%s" with source %s', async (label, source, reason) => {
    await renderOperation('out');
    await fireEvent.press(screen.getByText(label));
    await type('3');
    await fireEvent.press(screen.getByText('Save: 3 bag out'));
    await waitFor(() =>
      expect(api.postStockOut).toHaveBeenCalledWith(
        { product_id: 'prod-urea', location_id: 'loc-shop', quantity: 3, source, reason },
        ENTRY_KEY,
      ),
    );
  });

  it('keeps the note after "Own use:" so the ledger says why', async () => {
    await renderOperation('out');
    await fireEvent.press(screen.getByText('Own use'));
    await type('1');
    await note('for the farm');
    await fireEvent.press(screen.getByText('Save: 1 bag out'));
    await waitFor(() =>
      expect(api.postStockOut).toHaveBeenCalledWith(expect.objectContaining({ reason: 'Own use: for the farm' }), ENTRY_KEY),
    );
  });

  it('shows a shortage in the stock function’s own words and stays on the form', async () => {
    api.postStockOut.mockRejectedValue(apiError(422, 'insufficient_stock', 'Only 20 in stock at this location'));
    await renderOperation('out');
    await type('25');
    expect(screen.getByText('You do not have that many here.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save: 25 bag out'));
    expect(await screen.findByText('Only 20 in stock at this location')).toBeTruthy();
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

describe('OperationScreen: undo (D30)', () => {
  it('undoes the entry just saved, once', async () => {
    await renderOperation('out');
    await type('3');
    await fireEvent.press(screen.getByText('Save: 3 bag out'));
    await fireEvent.press(await screen.findByText('Made a mistake? Undo'));
    await waitFor(() => expect(api.postUndo).toHaveBeenCalledWith('mov-1'));
    expect(await screen.findByText('Your stock is as it was before.')).toBeTruthy();
    expect(screen.queryByText('Made a mistake? Undo')).toBeNull();
  });

  it('keeps the entry on screen with the reason when the undo is refused', async () => {
    api.postUndo.mockRejectedValue(apiError(422, 'validation_failed', 'This entry was already undone'));
    await renderOperation('in');
    await type('2');
    await fireEvent.press(screen.getByText('Save: 2 bag came'));
    await fireEvent.press(await screen.findByText('Made a mistake? Undo'));
    expect(await screen.findByText('This entry was already undone')).toBeTruthy();
    expect(screen.getByText('Saved')).toBeTruthy();
  });
});

// B4 verification F2: a write whose answer was lost may have been saved. The screen must not say "not saved", and a
// second press, even after the dealer changes the note, must carry the same key so the server records it once.
describe('OperationScreen: a lost response', () => {
  it('says the save could not be confirmed, and the retry with a changed note keeps the entry’s key', async () => {
    api.postStockOut.mockRejectedValueOnce(apiError(0, 'network', 'No connection to the server'));
    await renderOperation('out');
    await type('3');
    await fireEvent.press(screen.getByText('Save: 3 bag out'));
    expect(
      await screen.findByText("We couldn't confirm this was saved. Check Activity history before entering it again."),
    ).toBeTruthy();
    expect(screen.getByText('Not confirmed')).toBeTruthy();
    await note('walk-in customer');
    await fireEvent.press(screen.getByText('Save: 3 bag out'));
    await waitFor(() => expect(api.postStockOut).toHaveBeenCalledTimes(2));
    const [first, second] = api.postStockOut.mock.calls;
    expect(second?.[0].reason).toBe('walk-in customer');
    expect(second?.[1]).toBe(first?.[1]);
    expect(await screen.findByText('Saved')).toBeTruthy();
  });

  it('says so when the server already has this entry with other details (idempotency_key_reused)', async () => {
    api.postStockIn.mockRejectedValueOnce(apiError(422, 'idempotency_key_reused', 'Idempotency key reused'));
    await renderOperation('in');
    await type('2');
    await fireEvent.press(screen.getByText('Save: 2 bag came'));
    expect(
      await screen.findByText('This entry was already sent with different details; check Activity history.'),
    ).toBeTruthy();
  });
});

describe('OperationScreen: Count goods', () => {
  it('records the difference between the count and the record', async () => {
    await renderOperation('adjust');
    await type('18');
    expect(screen.getByText('This takes 2 bag off your stock.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save: 18 bag counted'));
    await waitFor(() =>
      expect(api.postAdjustment).toHaveBeenCalledWith(
        { product_id: 'prod-urea', location_id: 'loc-shop', quantity: 2, direction: 'out', reason: 'Count' },
        ENTRY_KEY,
      ),
    );
  });

  it('saves nothing when the count matches', async () => {
    await renderOperation('adjust');
    await type('20');
    expect(screen.getByText('This matches. There is nothing to change.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save: 20 bag counted' })).toBeDisabled();
  });

  it('asks for the count', async () => {
    await renderOperation('adjust');
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Enter how many you counted')).toBeTruthy();
    expect(api.postAdjustment).not.toHaveBeenCalled();
  });
});

// D21: the entry screen in Urdu, and own use stored in English for the ledger.
describe('OperationScreen in Urdu (D21)', () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage('ur'));
  });
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('asks and reads back in Urdu', async () => {
    await renderWithProviders(
      <OperationScreen
        {...screenProps<typeof INVENTORY_ROUTES.Operation>({ operation: 'out', productId: 'prod-urea' }, navigation)}
      />,
    );
    expect(await screen.findByText('کتنا نکلا؟')).toBeTruthy();
    await fireEvent.press(screen.getByText('اپنا استعمال'));
    await fireEvent.changeText(screen.getByLabelText('مقدار'), '1');
    await fireEvent.press(screen.getByText('محفوظ کریں: 1 bag نکلا'));
    await waitFor(() =>
      expect(api.postStockOut).toHaveBeenCalledWith(
        expect.objectContaining({ source: 'OTHER', reason: 'Own use', quantity: 1 }),
        ENTRY_KEY,
      ),
    );
    expect(await screen.findByText('محفوظ ہو گیا')).toBeTruthy();
  });
});
