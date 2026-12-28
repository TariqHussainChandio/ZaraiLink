import React from 'react';
import { Keyboard } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { PaymentOtpScreen } from './PaymentOtpScreen';
import { confirmGatewayPayment } from '../services/paymentsService';
import { ORDERS_ROUTES } from '../../constants/routes';
import { ApiError } from '../../../services/api/errors';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';

jest.mock('../services/paymentsService', () => ({
  confirmGatewayPayment: jest.fn(),
}));

const mockConfirm = confirmGatewayPayment as jest.Mock;

function makeProps() {
  return {
    navigation: { replace: jest.fn() },
    route: {
      params: {
        paymentId: 'payment-1',
        sentTo: '•••• 4500',
        otpHint: '123456',
      },
    },
  } as unknown as OrdersScreenProps<'PaymentOtp'>;
}

beforeEach(() => mockConfirm.mockReset());

describe('PaymentOtpScreen', () => {
  it('says where the code went and keeps Confirm disabled until all six digits are in', async () => {
    await renderWithQuery(<PaymentOtpScreen {...makeProps()} />);

    expect(
      screen.getByText('We sent a 6-digit code to •••• 4500.'),
    ).toBeTruthy();
    expect(screen.getByText('Use 123456 to continue.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Confirm payment' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('confirms with the code and shows the receipt when the payment went through', async () => {
    mockConfirm.mockResolvedValue({ id: 'payment-1', status: 'successful' });
    const props = makeProps();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderWithQuery(<PaymentOtpScreen {...props} />);

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
    await waitFor(() =>
      expect(mockConfirm).toHaveBeenCalledWith('payment-1', '123456'),
    );
    await waitFor(() =>
      expect(props.navigation.replace).toHaveBeenCalledWith(
        ORDERS_ROUTES.PaymentResult,
        { paymentId: 'payment-1' },
      ),
    );
    expect(dismiss).toHaveBeenCalled();
  });

  it('goes to the waiting screen when the gateway has not answered', async () => {
    mockConfirm.mockResolvedValue({ id: 'payment-1', status: 'processing' });
    const props = makeProps();
    await renderWithQuery(<PaymentOtpScreen {...props} />);

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
    await waitFor(() =>
      expect(props.navigation.replace).toHaveBeenCalledWith(
        ORDERS_ROUTES.PaymentProcessing,
        { paymentId: 'payment-1' },
      ),
    );
  });

  it('says the code is wrong, and goes nowhere, when the gateway refuses it', async () => {
    mockConfirm.mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'validation_failed',
        kind: 'validation',
        message: 'Incorrect code',
      }),
    );
    const props = makeProps();
    await renderWithQuery(<PaymentOtpScreen {...props} />);

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
    expect(
      await screen.findByText(
        'That code is not right. Check it and try again.',
      ),
    ).toBeTruthy();
    expect(props.navigation.replace).not.toHaveBeenCalled();
    // The rejected code cannot be sent a second time, which would use up another of the five tries.
    expect(
      screen.getByRole('button', { name: 'Confirm payment' }).props
        .accessibilityState.disabled,
    ).toBe(true);
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows a Banner for any other failure', async () => {
    mockConfirm.mockRejectedValue(new Error('Offline'));
    await renderWithQuery(<PaymentOtpScreen {...makeProps()} />);

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
    expect(
      await screen.findByText("Couldn't confirm the payment"),
    ).toBeTruthy();
  });

  it('offers a new code when this one has expired', async () => {
    mockConfirm.mockRejectedValue(
      new ApiError({ status: 409, code: 'code_expired', kind: 'conflict', message: 'expired' }),
    );
    const props = makeProps();
    await renderWithQuery(<PaymentOtpScreen {...props} />);

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
    await fireEvent.press(await screen.findByRole('button', { name: 'Send a new code' }));
    expect(props.navigation.replace).toHaveBeenCalledWith(ORDERS_ROUTES.PaymentGateway, { paymentId: 'payment-1' });
  });
});
