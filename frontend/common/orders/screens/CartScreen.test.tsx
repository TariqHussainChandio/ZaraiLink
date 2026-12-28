import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { CartScreen } from './CartScreen';
import { fetchListingById } from '../../marketplace/services/listingsService';
import { useCartStore, type CartItem } from '../../../state/cartStore';
import { AUTH_ROUTES, GUEST_SIGN_IN_TAB, MARKETPLACE_ROUTES } from '../../constants/routes';
import { useLoginNotice } from '../../auth';
import { useAuthStore } from '../../../state/authStore';
import { useCheckoutIntent } from '../../../state/checkoutIntentStore';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

jest.mock('../../marketplace/services/listingsService', () => ({
  fetchListingById: jest.fn(),
}));

// react-navigation's focus needs a NavigationContainer; the test calls the screen's focus effect itself.
let mockFocus: () => void = () => {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
  },
}));

const mockFetchListingById = fetchListingById as jest.Mock;

const mockSync = jest.fn();
jest.mock('../cartSync', () => ({ syncCart: () => mockSync() }));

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

/** What the API returns for a cart item's listing: its seller, town and today's price. */
const listingFor = (cartItem: CartItem, overrides: object = {}) => ({
  id: cartItem.listingId,
  owner_id: cartItem.sellerId,
  title: cartItem.title,
  price: cartItem.price,
  unit: cartItem.unit,
  images: [],
  owner: { id: cartItem.sellerId, full_name: cartItem.sellerId === 'seller-1' ? 'Chaudhry Seeds' : 'Nadia Batool', avatar_url: null },
  location: { country: 'Pakistan', province: 'Punjab', city: cartItem.sellerId === 'seller-1' ? 'Sargodha' : 'Okara' },
  ...overrides,
});

function makeNavigation() {
  return { navigate: jest.fn() } as unknown as MarketplaceScreenProps<'Cart'>['navigation'];
}

beforeEach(() => {
  useAuthStore.setState({ user: null, status: 'unauthenticated' });
  useCheckoutIntent.setState({ pending: false });
  useLoginNotice.getState().clear();
  useCartStore.setState({ items: [] });
  mockFetchListingById.mockReset();
  mockSync.mockReset().mockResolvedValue([]);
  mockFetchListingById.mockImplementation(async (id: string) => {
    const found = useCartStore.getState().items.find(candidate => candidate.listingId === id);
    return listingFor(found ?? item());
  });
});

describe('CartScreen', () => {
  it('flags a line that cannot be ordered and holds checkout until it is fixed', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never, status: 'authenticated' });
    useCartStore.setState({ items: [item()] });
    mockSync.mockResolvedValue([{ listing_id: 'listing-1', problem: 'not_enough' }]);
    const navigation = makeNavigation();
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByText('Quantity unavailable')).toBeTruthy();
    expect(screen.getByText('Fix the marked items to check out.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Go to checkout' }));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('shows an empty state with a next step when the cart has no items', async () => {
    const navigation = makeNavigation();
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);
    expect(screen.getByText('Your cart is empty')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Browse the market' }));
    expect(navigation.navigate).toHaveBeenCalledWith(MARKETPLACE_ROUTES.Browse);
  });

  it('groups the cart by seller, as checkout will, with line totals and the products sum', async () => {
    useCartStore.setState({
      items: [
        item({ price: 100, quantity: 2 }),
        item({ listingId: 'listing-2', sellerId: 'seller-2', title: 'Rice seeds', price: 50, quantity: 3 }),
      ],
    });
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);

    expect(await screen.findByText('Chaudhry Seeds · Sargodha')).toBeTruthy();
    expect(await screen.findByText('Nadia Batool · Okara')).toBeTruthy();
    expect(screen.getByText('Wheat seeds')).toBeTruthy();
    expect(screen.getByText('Rice seeds')).toBeTruthy();
    // Line totals, then the sum labelled "Products": each seller's delivery charge is shown at checkout.
    expect(screen.getByText('Rs 200')).toBeTruthy();
    expect(screen.getByText('Rs 150')).toBeTruthy();
    expect(screen.getByLabelText('Products Rs 350')).toBeTruthy();
    expect(screen.getByText('Each seller sets their own delivery charge. You see it at checkout.')).toBeTruthy();
  });

  it("charges today's price, not the one saved when the item was added", async () => {
    useCartStore.setState({ items: [item({ price: 100, quantity: 2 })] });
    mockFetchListingById.mockResolvedValue(listingFor(item(), { price: 120 }));
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);

    expect(await screen.findByText('Rs 120 per kg')).toBeTruthy();
    expect(screen.getByText('Was Rs 100 when you added it')).toBeTruthy();
    expect(screen.getByLabelText('Products Rs 240')).toBeTruthy();
  });

  it('still shows the cart, from what it saved, when a listing cannot be loaded', async () => {
    useCartStore.setState({ items: [item()] });
    mockFetchListingById.mockRejectedValue(new Error('offline'));
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);

    expect(await screen.findByText('Wheat seeds')).toBeTruthy();
    expect(screen.getByText('Seller')).toBeTruthy();
    expect(screen.getByLabelText('Products Rs 200')).toBeTruthy();
  });

  it('sets any quantity through the store, and stops at 1 instead of deleting the line', async () => {
    useCartStore.setState({ items: [item({ quantity: 2 })] });
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);
    await screen.findByText('Chaudhry Seeds · Sargodha');

    await fireEvent.press(screen.getByRole('button', { name: 'One more kg' }));
    expect(useCartStore.getState().items[0]?.quantity).toBe(3);

    await fireEvent.press(screen.getByRole('button', { name: '3 kgs' }));
    const box = screen.getByLabelText('Number of kgs');
    await fireEvent.changeText(box, '50');
    await fireEvent(box, 'submitEditing');
    expect(useCartStore.getState().items[0]?.quantity).toBe(50);
  });

  it('removes a line with "Removed" and Undo, which brings it back with its quantity (MK-16)', async () => {
    useCartStore.setState({ items: [item({ quantity: 4 })] });
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);
    await screen.findByText('Chaudhry Seeds · Sargodha');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Wheat seeds from the cart' }));
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(await screen.findByText('Wheat seeds removed')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useCartStore.getState().items).toEqual([expect.objectContaining({ listingId: 'listing-1', quantity: 4 })]);
  });

  it('goes to checkout when signed in', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never, status: 'authenticated' });
    useCartStore.setState({ items: [item()] });
    const navigation = makeNavigation();
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Go to checkout' }));
    expect(navigation.navigate).toHaveBeenCalledWith(MARKETPLACE_ROUTES.Checkout);
    expect(useCheckoutIntent.getState().pending).toBe(false);
  });

  it('sends a guest to sign in, keeping the cart and the wish to check out (D18)', async () => {
    useCartStore.setState({ items: [item()] });
    const tabNavigate = jest.fn();
    const navigation = { navigate: jest.fn(), getParent: () => ({ navigate: tabNavigate }) } as unknown as MarketplaceScreenProps<'Cart'>['navigation'];
    await renderWithQuery(<CartScreen navigation={navigation} route={{} as never} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in to check out' }));

    expect(navigation.navigate).not.toHaveBeenCalledWith(MARKETPLACE_ROUTES.Checkout);
    expect(tabNavigate).toHaveBeenCalledWith(GUEST_SIGN_IN_TAB, { screen: AUTH_ROUTES.Login, initial: false });
    expect(useCheckoutIntent.getState().pending).toBe(true);
    expect(useLoginNotice.getState().notice?.title).toBe('Sign in to place your order');
    expect(useCartStore.getState().items).toHaveLength(1);
  });

  it('asks again when the cart tab is returned to, so a new price shows', async () => {
    useCartStore.setState({ items: [item()] });
    await renderWithQuery(<CartScreen navigation={makeNavigation()} route={{} as never} />);
    await screen.findByText('Chaudhry Seeds · Sargodha');
    mockFetchListingById.mockResolvedValue(listingFor(item(), { price: 120 }));

    await act(async () => mockFocus());

    await waitFor(() => expect(screen.getByLabelText('Products Rs 240')).toBeTruthy());
  });
});
