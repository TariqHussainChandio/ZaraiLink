import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { PaymentMethodScreen } from './PaymentMethodScreen';
import { fetchOrderById } from '../../orders/services/ordersService';
import {
  fetchPaymentByOrderId,
  initiatePayment,
  changePaymentMethod,
  fetchPaymentMethods,
} from '../services/paymentsService';
import { useAuthStore } from '../../../state/authStore';
import { ORDERS_ROUTES } from '../../constants/routes';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';

jest.mock('../../orders/services/ordersService', () => ({
  fetchOrderById: jest.fn(),
}));
jest.mock('../services/paymentsService', () => ({
  fetchPaymentMethods: jest.fn(),
  fetchPaymentByOrderId: jest.fn(),
  initiatePayment: jest.fn(),
  changePaymentMethod: jest.fn(),
}));

const mockFetchOrder = fetchOrderById as jest.Mock;
const mockFetchPayment = fetchPaymentByOrderId as jest.Mock;
const mockInitiate = initiatePayment as jest.Mock;
const mockChange = changePaymentMethod as jest.Mock;

const order = {
  total: 1550,
  product_subtotal: 1500,
  delivery_charge: 50,
  seller: { id: 'seller-1', full_name: 'Green Farms' },
};

function makeProps() {
  return {
    navigation: { replace: jest.fn() },
    route: { params: { orderId: 'order-1' } },
  } as unknown as OrdersScreenProps<'PaymentMethod'>;
}

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  mockFetchOrder.mockReset();
  mockFetchPayment.mockReset();
  mockInitiate.mockReset();
  mockChange.mockReset();
  useAuthStore.setState({ user: { id: 'user-1' } as never });
});

describe('PaymentMethodScreen', () => {
  it('shows products and delivery on their own lines, and who is paid (BR-09, BR-11)', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue(null);
    await renderWithQuery(<PaymentMethodScreen {...makeProps()} />);

    expect(await screen.findByLabelText('Products Rs 1,500')).toBeTruthy();
    expect(screen.getByLabelText('Delivery charge Rs 50')).toBeTruthy();
    expect(screen.getByLabelText('Total Rs 1,550')).toBeTruthy();
    expect(
      screen.getByText(
        'You pay Green Farms directly. ZaraiLink does not hold your money.',
      ),
    ).toBeTruthy();
  });

  it('offers only Cash on delivery when the build has no payment gateway', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue(null);
    await renderWithQuery(<PaymentMethodScreen {...makeProps()} />);

    const cash = await screen.findByRole('radio', {
      name: /^Cash on delivery/,
    });
    expect(cash.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByRole('radio', { name: /^JazzCash/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Bank transfer/ })).toBeNull();
  });

  it('with the gateway, also offers JazzCash, Easypaisa and a card, and a wallet continues to the payment', async () => {
    (fetchPaymentMethods as jest.Mock).mockResolvedValue([
      'cod',
      'jazzcash',
      'easypaisa',
      'card',
    ]);
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue(null);
    mockInitiate.mockResolvedValue({ id: 'payment-3' });
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);

    expect(
      await screen.findByRole('radio', { name: /^Easypaisa/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: /^Debit or credit card/ }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: /^JazzCash/ }));
    expect(
      screen.getByRole('radio', { name: /^JazzCash/ }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await fireEvent.press(
      screen.getByRole('button', { name: 'Continue to payment' }),
    );

    await waitFor(() =>
      expect(mockInitiate).toHaveBeenCalledWith('order-1', 'jazzcash'),
    );
    expect(props.navigation.replace).toHaveBeenCalledWith(
      ORDERS_ROUTES.PaymentGateway,
      { paymentId: 'payment-3' },
    );
  });

  it('lets the buyer pay again after a failed payment, and finishes an unfinished gateway payment', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue({
      id: 'payment-old',
      status: 'failed',
      provider: 'sandbox',
    });
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);
    expect(
      await screen.findByRole('radio', { name: /^Cash on delivery/ }),
    ).toBeTruthy();
    expect(props.navigation.replace).not.toHaveBeenCalled();
  });

  it('opens an unfinished gateway payment instead of starting a second one', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue({
      id: 'payment-4',
      status: 'pending',
      provider: 'sandbox',
    });
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);
    await waitFor(() =>
      expect(props.navigation.replace).toHaveBeenCalledWith(
        ORDERS_ROUTES.PaymentGateway,
        { paymentId: 'payment-4' },
      ),
    );
  });

  it('redirects straight to PaymentProcessing when a payment already exists', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue({ id: 'payment-1' });
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);

    await waitFor(() =>
      expect(props.navigation.replace).toHaveBeenCalledWith(
        ORDERS_ROUTES.PaymentProcessing,
        {
          paymentId: 'payment-1',
        },
      ),
    );
  });

  it('starts the payment with cash on delivery and moves to PaymentProcessing', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue(null);
    mockInitiate.mockResolvedValue({ id: 'payment-2' });
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Confirm cash on delivery' }),
    );

    await waitFor(() =>
      expect(mockInitiate).toHaveBeenCalledWith('order-1', 'cod'),
    );
    expect(props.navigation.replace).toHaveBeenCalledWith(
      ORDERS_ROUTES.PaymentProcessing,
      { paymentId: 'payment-2' },
    );
  });

  it('shows a Banner, not an alert, when the payment cannot be started', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue(null);
    mockInitiate.mockRejectedValue(new Error('Gateway unavailable'));
    const props = makeProps();
    await renderWithQuery(<PaymentMethodScreen {...props} />);

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Confirm cash on delivery' }),
    );

    expect(await screen.findByText("Couldn't start the payment")).toBeTruthy();
    expect(screen.getByText('Gateway unavailable')).toBeTruthy();
    expect(props.navigation.replace).not.toHaveBeenCalled();
  });

  it('shows a Banner with "Try again" instead of spinning forever when the order cannot be loaded (MK-03)', async () => {
    mockFetchOrder.mockRejectedValueOnce(new Error('Server down'));
    mockFetchPayment.mockResolvedValue(null);
    await renderWithQuery(<PaymentMethodScreen {...makeProps()} />);
    expect(await screen.findByText("Couldn't load this order")).toBeTruthy();

    mockFetchOrder.mockResolvedValue(order);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Total Rs 1,550')).toBeTruthy();
  });

  it('swaps an open payment for another method instead of leaving the screen, when asked to change', async () => {
    mockFetchOrder.mockResolvedValue(order);
    mockFetchPayment.mockResolvedValue({ id: 'payment-1', method: 'jazzcash', provider: 'sandbox', status: 'pending' });
    mockChange.mockResolvedValue({ id: 'payment-2' });
    const props = {
      navigation: { replace: jest.fn() },
      route: { params: { orderId: 'order-1', change: true } },
    } as unknown as OrdersScreenProps<'PaymentMethod'>;
    await renderWithQuery(<PaymentMethodScreen {...props} />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Change payment method' }));
    await waitFor(() => expect(mockChange).toHaveBeenCalledWith('order-1', 'cod'));
    expect(mockInitiate).not.toHaveBeenCalled();
    expect(props.navigation.replace).toHaveBeenCalledWith(ORDERS_ROUTES.PaymentProcessing, { paymentId: 'payment-2' });
  });

  it('offers only cash once the seller has accepted the order, gateway or not', async () => {
    (fetchPaymentMethods as jest.Mock).mockResolvedValue(['cod', 'jazzcash', 'easypaisa', 'card']);
    mockFetchOrder.mockResolvedValue({ ...order, status: 'confirmed' });
    mockFetchPayment.mockResolvedValue(null);
    await renderWithQuery(<PaymentMethodScreen {...makeProps()} />);

    expect(await screen.findByRole('radio', { name: /^Cash on delivery/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^JazzCash/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Debit or credit card/ })).toBeNull();
  });
});
