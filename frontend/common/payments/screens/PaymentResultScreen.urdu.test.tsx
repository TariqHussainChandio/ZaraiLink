import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { PaymentResultScreen } from './PaymentResultScreen';
import { PaymentMethodOptions } from '../components/PaymentMethodOptions';
import { fetchOrderById } from '../../orders/services/ordersService';
import {
  fetchPaymentById,
  fetchPaymentByOrderId,
  fetchPaymentMethods,
} from '../services/paymentsService';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';

jest.mock('../../orders/services/ordersService', () => ({
  fetchOrderById: jest.fn(),
}));
jest.mock('../services/paymentsService', () => ({
  fetchPaymentMethods: jest.fn(),
  fetchPaymentById: jest.fn(),
  fetchPaymentByOrderId: jest.fn(),
}));

const props = {
  navigation: { reset: jest.fn() },
  route: { params: { paymentId: 'payment-1' } },
} as unknown as OrdersScreenProps<'PaymentResult'>;

beforeEach(async () => {
  await i18n.changeLanguage('ur');
  (fetchPaymentById as jest.Mock).mockReset();
  (fetchOrderById as jest.Mock).mockReset().mockResolvedValue({
    total: 1550,
    product_subtotal: 1500,
    delivery_charge: 50,
    seller: { id: 'seller-1', full_name: 'Green Farms' },
  });
  (fetchPaymentByOrderId as jest.Mock).mockReset().mockResolvedValue(null);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

describe('Payments in Urdu (D21)', () => {
  it('says a refund was the seller returning the money, never ZaraiLink holding it (BR-11)', async () => {
    (fetchPaymentById as jest.Mock).mockResolvedValue({
      id: 'payment-1',
      order_id: 'order-1',
      amount: 1550,
      method: 'cod',
      status: 'refunded',
    });
    await renderWithQuery(<PaymentResultScreen {...props} />);

    expect(await screen.findByText('رقم واپس ہو گئی')).toBeTruthy();
    expect(
      screen.getByText(
        'فروخت کنندہ نے یہ رقم براہِ راست آپ کو واپس کر دی۔ ZaraiLink نے یہ رقم کبھی اپنے پاس نہیں رکھی۔',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'آرڈر پر واپس جائیں' }),
    ).toBeTruthy();
  });

  it('names cash on delivery, the wallets and the card in Urdu', async () => {
    (fetchPaymentMethods as jest.Mock).mockResolvedValue([
      'cod',
      'jazzcash',
      'easypaisa',
      'card',
    ]);
    await renderWithQuery(
      <PaymentMethodOptions
        value="cod"
        onChange={jest.fn()}
        sellerName="Green Farms"
      />,
    );

    expect(await screen.findByText('JazzCash')).toBeTruthy();
    expect(screen.getByText('آپ کیسے ادائیگی کریں گے؟')).toBeTruthy();
    expect(screen.getByText('کیش آن ڈیلیوری')).toBeTruthy();
    expect(
      screen.getByText('سامان ملنے پر Green Farms کو نقد رقم دیں۔'),
    ).toBeTruthy();
    expect(screen.getByText('JazzCash')).toBeTruthy();
    expect(screen.getByText('ڈیبٹ یا کریڈٹ کارڈ')).toBeTruthy();
    expect(
      screen.getByText('اپنے JazzCash موبائل اکاؤنٹ سے ادائیگی کریں۔'),
    ).toBeTruthy();
  });
});
