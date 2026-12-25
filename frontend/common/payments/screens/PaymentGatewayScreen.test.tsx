import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { PaymentGatewayScreen } from './PaymentGatewayScreen';
import { fetchOrderById } from '../../orders/services/ordersService';
import {
  fetchPaymentById,
  fetchPaymentByOrderId,
  startGatewayPayment,
} from '../services/paymentsService';
import { ORDERS_ROUTES } from '../../constants/routes';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';

jest.mock('../../orders/services/ordersService', () => ({
  fetchOrderById: jest.fn(),
}));
jest.mock('../services/paymentsService', () => ({
  fetchPaymentById: jest.fn(),
  fetchPaymentByOrderId: jest.fn(),
  startGatewayPayment: jest.fn(),
}));

const mockFetchPayment = fetchPaymentById as jest.Mock;
const mockStart = startGatewayPayment as jest.Mock;

const payment = (overrides: object = {}) => ({
  id: 'payment-1',
  order_id: 'order-1',
  amount: 1550,
  method: 'jazzcash',
  provider: 'sandbox',
  status: 'pending',
  ...overrides,
});

function makeProps() {
  return {
    navigation: { replace: jest.fn(), navigate: jest.fn() },
    route: { params: { paymentId: 'payment-1' } },
  } as unknown as OrdersScreenProps<'PaymentGateway'>;
}

beforeEach(() => {
  mockFetchPayment.mockReset();
  mockStart.mockReset();
  (fetchOrderById as jest.Mock).mockReset().mockResolvedValue({
    total: 1550,
    product_subtotal: 1500,
    delivery_charge: 50,
    seller: { id: 'seller-1', full_name: 'Green Farms' },
  });
  (fetchPaymentByOrderId as jest.Mock).mockReset().mockResolvedValue(null);
});

describe('PaymentGatewayScreen', () => {
  it('asks a wallet payment for the account number, and shows the delivery line (BR-09) and who is paid (BR-11)', async () => {
    mockFetchPayment.mockResolvedValue(payment());
    await renderWithQuery(<PaymentGatewayScreen {...makeProps()} />);

    expect(await screen.findByText('JazzCash')).toBeTruthy();
    expect(screen.getByLabelText('Delivery charge Rs 50')).toBeTruthy();
    expect(
      screen.getByText(
        'You pay Green Farms directly. ZaraiLink does not hold your money.',
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText('Mobile number')).toBeTruthy();
    expect(screen.queryByLabelText('Card number')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Send code' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('sends the number as E.164 and goes on to the code screen with where it was sent', async () => {
    mockFetchPayment.mockResolvedValue(payment());
    mockStart.mockResolvedValue({
      payment: payment({ status: 'processing' }),
      sent_to: '•••• 4500',
      otp_hint: '123456',
    });
    const props = makeProps();
    await renderWithQuery(<PaymentGatewayScreen {...props} />);

    await fireEvent.changeText(
      await screen.findByLabelText('Mobile number'),
      '0300 1234500',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(mockStart).toHaveBeenCalledWith('payment-1', {
        mobile: '+923001234500',
      }),
    );
    expect(props.navigation.navigate).toHaveBeenCalledWith(
      ORDERS_ROUTES.PaymentOtp,
      {
        paymentId: 'payment-1',
        sentTo: '•••• 4500',
        otpHint: '123456',
      },
    );
  });

  it('asks a card payment for the card, formats it as it is typed, and sends it', async () => {
    mockFetchPayment.mockResolvedValue(payment({ method: 'card' }));
    mockStart.mockResolvedValue({
      payment: payment({ method: 'card', status: 'processing' }),
      sent_to: '•••• 4242',
      otp_hint: '123456',
    });
    await renderWithQuery(<PaymentGatewayScreen {...makeProps()} />);

    await fireEvent.changeText(
      await screen.findByLabelText('Card number'),
      '4242424242424242',
    );
    expect(screen.getByLabelText('Card number').props.value).toBe(
      '4242 4242 4242 4242',
    );
    await fireEvent.changeText(screen.getByLabelText('Expiry (MM/YY)'), '1230');
    expect(screen.getByLabelText('Expiry (MM/YY)').props.value).toBe('12/30');
    await fireEvent.changeText(screen.getByLabelText('Security code'), '123');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(mockStart).toHaveBeenCalledWith('payment-1', {
        card_number: '4242 4242 4242 4242',
        expiry: '12/30',
        cvc: '123',
      }),
    );
  });

  it('shows a Banner, and stays here, when the gateway refuses the entry', async () => {
    mockFetchPayment.mockResolvedValue(payment({ method: 'card' }));
    mockStart.mockRejectedValue(new Error('Card refused'));
    const props = makeProps();
    await renderWithQuery(<PaymentGatewayScreen {...props} />);
    await fireEvent.changeText(
      await screen.findByLabelText('Card number'),
      '4000000000000002',
    );
    await fireEvent.changeText(screen.getByLabelText('Expiry (MM/YY)'), '1230');
    await fireEvent.changeText(screen.getByLabelText('Security code'), '123');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    expect(await screen.findByText("Couldn't send the code")).toBeTruthy();
    expect(props.navigation.navigate).not.toHaveBeenCalled();
  });

  it('flags a wrong card entry as it is typed and keeps Send code off until it is fixed', async () => {
    mockFetchPayment.mockResolvedValue(payment({ method: 'card' }));
    const props = makeProps();
    await renderWithQuery(<PaymentGatewayScreen {...props} />);
    await fireEvent.changeText(
      await screen.findByLabelText('Card number'),
      '4242424242424243',
    );
    expect(
      await screen.findByText(
        'This card number looks wrong. Check each digit.',
      ),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Expiry (MM/YY)'), '3');
    expect(
      await screen.findByText('The month must be between 01 and 12.'),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Expiry (MM/YY)'), '0120');
    expect(await screen.findByText('This card has expired.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Security code'), '123');
    expect(
      screen.getByRole('button', { name: 'Send code' }).props.accessibilityState
        ?.disabled,
    ).toBe(true);

    await fireEvent.changeText(
      screen.getByLabelText('Card number'),
      '4242424242424242',
    );
    await fireEvent.changeText(screen.getByLabelText('Expiry (MM/YY)'), '1230');
    expect(
      screen.queryByText('This card number looks wrong. Check each digit.'),
    ).toBeNull();
    expect(screen.queryByText('This card has expired.')).toBeNull();
  });

  it('shows the result instead of the form when the payment is already settled', async () => {
    mockFetchPayment.mockResolvedValue(payment({ status: 'successful' }));
    const props = makeProps();
    await renderWithQuery(<PaymentGatewayScreen {...props} />);
    await waitFor(() =>
      expect(props.navigation.replace).toHaveBeenCalledWith(
        ORDERS_ROUTES.PaymentResult,
        { paymentId: 'payment-1' },
      ),
    );
  });
});
