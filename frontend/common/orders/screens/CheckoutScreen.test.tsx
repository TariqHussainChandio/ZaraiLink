import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '../../../testUtils/renderWithProviders';
import { CheckoutScreen } from './CheckoutScreen';
import { checkout } from '../services/ordersService';
import {
  initiatePayment,
  fetchPaymentMethods,
} from '../../payments/services/paymentsService';
import { fetchListingById } from '../../marketplace/services/listingsService';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore, type CartItem } from '../../../state/cartStore';
import { MARKETPLACE_ROUTES } from '../../constants/routes';
import { ApiError } from '../../../services/api/errors';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

jest.mock('../services/ordersService', () => ({
  checkout: jest.fn(),
}));
jest.mock('../../payments/services/paymentsService', () => ({
  fetchPaymentMethods: jest.fn(),
  initiatePayment: jest.fn(),
}));
jest.mock('../../marketplace/services/listingsService', () => ({
  fetchListingById: jest.fn(),
}));

jest.mock('../../profile/services/addressService', () => ({
  fetchAddresses: jest.fn().mockResolvedValue([]),
}));

const mockCheckout = checkout as jest.Mock;
const mockInitiatePayment = initiatePayment as jest.Mock;
const mockFetchListingById = fetchListingById as jest.Mock;

const item = (overrides: Partial<CartItem> = {}): CartItem => ({
  listingId: 'listing-1',
  sellerId: 'seller-1',
  title: 'Wheat seeds',
  price: 100,
  unit: 'kg',
  image: null,
  quantity: 2,
  ...overrides,
});

const SELLERS: Record<string, { name: string; city: string; charge: number }> = {
  'seller-1': { name: 'Chaudhry Seeds', city: 'Sargodha', charge: 150 },
  'seller-2': { name: 'Nadia Batool', city: 'Okara', charge: 0 },
};

// The signed-in buyer's profile: what the delivery form starts with.
const PROFILE = { street: 'House 4, Canal Road', village: 'Chak 12', city: 'Sargodha', phone: '+923001234567' };

/** What checkout sends for a delivery from that profile. */
const request = (expected: Record<string, number>, methods: Record<string, string> = {}) => ({
  cart_items: [{ listing_id: 'listing-1', quantity: 2 }],
  fulfilment: 'delivery',
  delivery_address: 'House 4, Canal Road, Chak 12',
  delivery_city: 'Sargodha',
  contact_phone: '+923001234567',
  buyer_note: null,
  payment_methods: { ...Object.fromEntries(Object.keys(expected).map(seller => [seller, 'cod'])), ...methods },
  expected_totals: expected,
});

function makeNavigation() {
  return {
    popToTop: jest.fn(),
    navigate: jest.fn(),
  } as unknown as MarketplaceScreenProps<'Checkout'>['navigation'];
}

const placed = (id: string, sellerId: string, total: number) => ({
  id,
  seller_id: sellerId,
  total,
  status: 'pending',
});

const NEXT = 'Continue';
const next = () => fireEvent.press(screen.getByRole('button', { name: NEXT }));

/** Step 2: how to pay. The delivery form starts filled from the profile, so it lets the buyer straight on. */
async function toPayment() {
  await next();
  await screen.findByLabelText('Step 2 of 3, Payment, current step');
}

/** Step 3: the review, once every seller's listing has loaded. */
async function toReview(heading = 'Chaudhry Seeds · Sargodha') {
  await toPayment();
  await next();
  await screen.findByText(heading);
}

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  mockCheckout.mockReset();
  mockInitiatePayment.mockReset().mockResolvedValue({ id: 'payment-1' });
  mockFetchListingById.mockReset();
  mockFetchListingById.mockImplementation(async (id: string) => {
    const found =
      useCartStore
        .getState()
        .items.find(candidate => candidate.listingId === id) ?? item();
    const seller = SELLERS[found.sellerId]!;
    return {
      id,
      owner_id: found.sellerId,
      price: found.price,
      unit: found.unit,
      title: found.title,
      owner: { id: found.sellerId, full_name: seller.name, avatar_url: null, delivery_charge: seller.charge },
      location: { country: 'Pakistan', province: 'Punjab', city: seller.city },
    };
  });
  useAuthStore.setState({ user: { id: 'user-1' } as never, profile: PROFILE as never });
  useCartStore.setState({ items: [item()] });
});

describe('CheckoutScreen', () => {
  it('titles each section with the seller and town, and shows the grand total in the action bar', async () => {
    useCartStore.setState({
      items: [
        item({ price: 100, quantity: 2 }),
        item({
          listingId: 'listing-2',
          sellerId: 'seller-2',
          title: 'Rice seeds',
          price: 50,
          quantity: 1,
        }),
      ],
    });
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );

    await toReview();
    expect(await screen.findByText('Nadia Batool · Okara')).toBeTruthy();
    expect(screen.getByText('2 kg × Wheat seeds')).toBeTruthy();
    expect(screen.getByText('1 kg × Rice seeds')).toBeTruthy();
    expect(screen.getByLabelText('Rs 400, Total with delivery')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Place 2 orders' })).toBeTruthy();
  });

  it("shows the seller's delivery charge as its own line with who is paid (BR-09, BR-11)", async () => {
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toReview();

    expect(screen.getByLabelText('Products Rs 200')).toBeTruthy();
    expect(screen.getByLabelText('Delivery charge Rs 150')).toBeTruthy();
    expect(screen.getByText('Chaudhry Seeds charges Rs 150 to deliver.')).toBeTruthy();
    // The buyer cannot type it: the seller sets it on their profile (D23).
    expect(screen.queryByLabelText('Delivery charge')).toBeNull();
    expect(
      screen.getByText(
        'You pay Chaudhry Seeds directly. ZaraiLink does not hold your money.',
      ),
    ).toBeTruthy();
  });

  it('says "Free delivery" for a seller who charges nothing', async () => {
    useCartStore.setState({ items: [item({ sellerId: 'seller-2' })] });
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toReview('Nadia Batool · Okara');
    expect(screen.getByText('Free delivery')).toBeTruthy();
    expect(screen.getByLabelText('Delivery charge Rs 0')).toBeTruthy();
  });

  it('charges no delivery and asks for no address when the buyer collects', async () => {
    mockCheckout.mockResolvedValue([placed('order-1', 'seller-1', 200)]);
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: "I'll collect" }));

    expect(screen.queryByLabelText('Delivery address')).toBeNull();
    await toReview();
    expect(screen.getByLabelText('Delivery charge Rs 0')).toBeTruthy();
    expect(screen.getByLabelText('Rs 200, Total with delivery')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText('Order placed');
    expect(mockCheckout).toHaveBeenCalledWith({
      ...request({ 'seller-1': 200 }),
      fulfilment: 'pickup',
      delivery_address: null,
      delivery_city: null,
    });
  });

  it('does not place an order with no address or phone, and says what is missing', async () => {
    useAuthStore.setState({ profile: null });
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
        await next();

    expect(await screen.findByText('Enter the address to deliver to')).toBeTruthy();
    expect(screen.getByText('Enter the city or village')).toBeTruthy();
    expect(screen.getByText('Enter a phone number like 0300 1234567')).toBeTruthy();
    expect(mockCheckout).not.toHaveBeenCalled();
  });

  it('when a price or charge changed, says so, loads the listings again and keeps the cart', async () => {
    mockCheckout.mockRejectedValue(
      new ApiError({ status: 409, code: 'checkout_changed', kind: 'conflict', message: 'changed' }),
    );
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toReview();
    mockFetchListingById.mockClear();

    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(
      await screen.findByText('A price or delivery charge changed. Check the new total, then place the order again.'),
    ).toBeTruthy();
    await waitFor(() => expect(mockFetchListingById).toHaveBeenCalled());
    expect(useCartStore.getState().items).toEqual([item()]);
  });

  it("cannot place an order while the seller's listing could not be loaded, so no unseen total is charged", async () => {
    mockFetchListingById.mockRejectedValue(new Error('offline'));
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );

    expect(await screen.findByText("Some items couldn't be loaded")).toBeTruthy();
    await toPayment();
    await next();
    expect(screen.getByRole('button', { name: 'Place order' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('offers Cash on delivery as chosen, and no wallet or card without the payment gateway (MK-05)', async () => {
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toPayment();

    expect(
      screen.getByLabelText('How will you pay Chaudhry Seeds?').props
        .accessibilityRole,
    ).toBe('radiogroup');
    const cash = screen.getByRole('radio', { name: /^Cash on delivery/ });
    expect(cash.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByRole('radio', { name: /^JazzCash/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Bank transfer/ })).toBeNull();
  });

  it("charges today's price, not the one saved in the cart", async () => {
    mockFetchListingById.mockResolvedValue({
      id: 'listing-1',
      owner_id: 'seller-1',
      price: 120,
      unit: 'kg',
      title: 'Wheat seeds',
      owner: { id: 'seller-1', full_name: 'Chaudhry Seeds', avatar_url: null, delivery_charge: 0 },
      location: null,
    });
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    expect(
      await screen.findByLabelText('Rs 240, Total with delivery'),
    ).toBeTruthy();
  });

  it('places the order with the delivery details, starts its payment, and shows where each order is', async () => {
    mockCheckout.mockResolvedValue([placed('order-1', 'seller-1', 350)]);
    const navigation = makeNavigation();
    await renderWithProviders(
      <CheckoutScreen navigation={navigation} route={{} as never} />,
    );
    await toReview();
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(await screen.findByText('Order placed')).toBeTruthy();
    expect(mockCheckout).toHaveBeenCalledWith(request({ 'seller-1': 350 }));
    // Payment is part of checkout now: no separate "Pay now" step afterwards.
    expect(mockInitiatePayment).toHaveBeenCalledWith('order-1', 'cod');
    expect(useCartStore.getState().items).toEqual([]);
    expect(screen.getByText('Chaudhry Seeds')).toBeTruthy();
    expect(screen.getByText('Rs 350 · Cash on delivery')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Continue shopping' }),
    );
    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  });

  it('with the gateway, pays a JazzCash order now: starts the payment with that method and lists it as "Tap to pay"', async () => {
    (fetchPaymentMethods as jest.Mock).mockResolvedValue([
      'cod',
      'jazzcash',
      'easypaisa',
      'card',
    ]);
    mockCheckout.mockResolvedValue([placed('order-1', 'seller-1', 200)]);
    mockInitiatePayment.mockResolvedValue({ id: 'payment-9' });
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toPayment();
    await fireEvent.press(await screen.findByRole('radio', { name: /^JazzCash/ }));
    await next();
    await screen.findByText('Chaudhry Seeds · Sargodha');
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(await screen.findByText('Pay to send your orders')).toBeTruthy();
    expect(mockInitiatePayment).toHaveBeenCalledWith('order-1', 'jazzcash');
    expect(mockCheckout).toHaveBeenCalledWith(request({ 'seller-1': 350 }, { 'seller-1': 'jazzcash' }));
    expect(screen.getByText('Rs 200 · JazzCash · Tap to pay')).toBeTruthy();
  });

  it('keeps the order, and says to choose how to pay, when only the payment could not be started', async () => {
    mockCheckout.mockResolvedValue([placed('order-1', 'seller-1', 200)]);
    mockInitiatePayment.mockRejectedValue(new Error('Payment service down'));
    await renderWithProviders(
      <CheckoutScreen navigation={makeNavigation()} route={{} as never} />,
    );
    await toReview();
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(await screen.findByText('Order placed')).toBeTruthy();
    expect(
      screen.getByText('Rs 200 · Choose how to pay in the order'),
    ).toBeTruthy();
  });

  it('shows a Banner and keeps the cart when checkout rejects, with no payment started', async () => {
    mockCheckout.mockRejectedValue(new Error('Listing sold out'));
    const navigation = makeNavigation();
    await renderWithProviders(
      <CheckoutScreen navigation={navigation} route={{} as never} />,
    );
    await toReview();
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(await screen.findByText("Couldn't place your order")).toBeTruthy();
    expect(screen.getByText('Listing sold out')).toBeTruthy();
    expect(useCartStore.getState().items).toEqual([item()]);
    expect(mockInitiatePayment).not.toHaveBeenCalled();
    expect(navigation.popToTop).not.toHaveBeenCalled();
  });

  it('tells the buyer the quantity is short, keeps the cart, and never shows a stock figure', async () => {
    // The server's refusal names the listing, never the dealer's figure (SRDS §15); the app shows the message for the
    // stable code, so no number could reach the screen even if one were sent.
    mockCheckout.mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'insufficient_stock',
        kind: 'validation',
        message: 'Not enough stock for Wheat seeds.',
      }),
    );
    const navigation = makeNavigation();
    await renderWithProviders(
      <CheckoutScreen navigation={navigation} route={{} as never} />,
    );
    await toReview();
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

    expect(
      await screen.findByText(
        'That quantity is not in stock. Choose a smaller amount.',
      ),
    ).toBeTruthy();
    // The message comes from the stable code, so the server's own text, and any figure in it, never reaches the screen.
    expect(screen.queryByText(/Not enough stock/)).toBeNull();
    expect(useCartStore.getState().items).toEqual([item()]);
    expect(mockInitiatePayment).not.toHaveBeenCalled();
    expect(navigation.popToTop).not.toHaveBeenCalled();
  });

  it('offers no Place order for an emptied cart, instead of "Total Rs 0" with a live button', async () => {
    useCartStore.setState({ items: [] });
    const navigation = makeNavigation();
    await renderWithProviders(
      <CheckoutScreen navigation={navigation} route={{} as never} />,
    );

    expect(screen.getByText('Your cart is empty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Place/ })).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Browse the market' }),
    );
    await waitFor(() =>
      expect(navigation.navigate).toHaveBeenCalledWith(
        MARKETPLACE_ROUTES.Browse,
      ),
    );
  });
});
