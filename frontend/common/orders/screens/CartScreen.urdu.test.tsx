import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { CartScreen } from './CartScreen';
import { fetchListingById } from '../../marketplace/services/listingsService';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore, type CartItem } from '../../../state/cartStore';
import type { OrdersText } from '../i18n/translations';
import { orderNextStep } from '../utils/orderCopy';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

jest.mock('../../marketplace/services/listingsService', () => ({
  fetchListingById: jest.fn(),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: jest.fn(),
}));

const item: CartItem = {
  listingId: 'listing-1',
  sellerId: 'seller-1',
  title: 'Wheat seeds',
  price: 1500,
  unit: 'kg',
  image: null,
  quantity: 2,
};

const navigation = { navigate: jest.fn() } as unknown as MarketplaceScreenProps<'Cart'>['navigation'];

beforeEach(async () => {
  await i18n.changeLanguage('ur');
  useAuthStore.setState({ user: null, status: 'unauthenticated' });
  useCartStore.setState({ items: [] });
  (fetchListingById as jest.Mock).mockReset().mockResolvedValue({
    id: item.listingId,
    owner_id: item.sellerId,
    title: item.title,
    price: item.price,
    unit: item.unit,
    images: [],
    owner: { id: item.sellerId, full_name: 'Chaudhry Seeds', avatar_url: null },
    location: { country: 'Pakistan', province: 'Punjab', city: 'Sargodha' },
  });
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('CartScreen in Urdu (D21)', () => {
  it('says the cart is empty in Urdu', async () => {
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);
    expect(screen.getByText('آپ کا کارٹ خالی ہے')).toBeTruthy();
    expect(screen.getByText('منڈی دیکھیں')).toBeTruthy();
  });

  it('shows the cart in Urdu, prices in Western digits with Rs, and delivery as its own charge (BR-09)', async () => {
    useCartStore.setState({ items: [item] });
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByText('Chaudhry Seeds · Sargodha')).toBeTruthy();
    expect(screen.getByText('\u200FRs 1,500 فی kg')).toBeTruthy();
    expect(screen.getByText('مصنوعات')).toBeTruthy();
    expect(screen.getByText('ہر فروخت کنندہ اپنا ڈیلیوری چارج خود مقرر کرتا ہے۔ یہ چیک آؤٹ پر نظر آئے گا۔')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'چیک آؤٹ کے لیے سائن اِن کریں' })).toBeTruthy();
  });

  it('says the next step of an order in Urdu, with the names as data', () => {
    const t = i18n.getFixedT('ur', 'orders') as OrdersText;
    expect(orderNextStep(t, 'pending', 'buyer', { buyer: 'Ali Khan', seller: 'Green Farms' }, false)).toBe(
      '\u200FGreen Farms کی طرف سے آپ کے آرڈر کی تصدیق کا انتظار ہے۔',
    );
  });
});
