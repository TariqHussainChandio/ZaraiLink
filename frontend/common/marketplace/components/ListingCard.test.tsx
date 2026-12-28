import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { ListingCard } from './ListingCard';
import type { ListingWithRelations } from '../types/marketplace';
import { fetchWishlist, mergeWishlist, setWishlisted } from '../services/listingsService';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore } from '../../../state/cartStore';
import { useWishlistStore } from '../../../state/wishlistStore';

jest.mock('../services/listingsService', () => ({ fetchWishlist: jest.fn(), mergeWishlist: jest.fn(), setWishlisted: jest.fn() }));

const baseListing: ListingWithRelations = {
  id: 'l1',
  owner_id: 'u1',
  category_id: 'c1',
  title: 'DAP Fertilizer 50kg',
  description: null,
  price: 4500,
  unit: 'bag',
  quantity: 10,
  images: [],
  status: 'active',
  crop_compatibility: [],
  brand: null,
  condition: null,
  location: null,
  seller_role: 'dealer',
  inventory_product_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  category: { id: 'c1', name: 'Fertilizers', slug: 'fertilizers' },
  owner: { id: 'u1', full_name: 'AgriMart', avatar_url: null },
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user: null, role: null });
  useCartStore.setState({ items: [] });
  useWishlistStore.setState({ byUser: {} });
});

describe('ListingCard', () => {
  it('leads with the price and unit, then the name, the stars and the town', async () => {
    await renderWithQuery(
      <ListingCard
        listing={{ ...baseListing, rating_avg: 4.5, rating_count: 3, location: { country: 'Pakistan', province: 'Punjab', city: 'Sargodha' } }}
        onPress={() => {}}
      />,
    );
    expect(screen.getByLabelText('Rs 4,500, per bag')).toBeTruthy();
    expect(screen.getByText('DAP Fertilizer 50kg')).toBeTruthy();
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(screen.getByText('(3)')).toBeTruthy();
    expect(screen.getByText('· Sargodha')).toBeTruthy();
  });

  it('shows no stars for a listing nobody has reviewed', async () => {
    await renderWithQuery(<ListingCard listing={{ ...baseListing, rating_count: 0 }} onPress={() => {}} />);
    expect(screen.queryByText('(0)')).toBeNull();
    expect(screen.queryByText('0.0')).toBeNull();
  });

  it('is one button whose spoken label carries the name, price, rating, town and low stock', async () => {
    await renderWithQuery(
      <ListingCard
        listing={{ ...baseListing, availability: 'low_stock', rating_avg: 4, rating_count: 2, location: { country: null, province: null, city: 'Sargodha' } }}
        onPress={() => {}}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'DAP Fertilizer 50kg, Rs 4,500 per bag, 4.0 out of 5 from 2 reviews, Sargodha, Low stock' }),
    ).toBeTruthy();
  });

  it('puts one in the cart from the card, without opening the listing', async () => {
    const onPress = jest.fn();
    await renderWithQuery(<ListingCard listing={baseListing} onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add DAP Fertilizer 50kg to cart' }));
    expect(useCartStore.getState().items).toEqual([expect.objectContaining({ listingId: 'l1', quantity: 1 })]);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /wishlist/i })).toBeNull();
  });

  it('offers no add button on the seller\'s own listing or one that is sold out', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as never, role: 'dealer' });
    const { rerender } = await renderWithQuery(<ListingCard listing={baseListing} onPress={() => {}} />);
    expect(screen.queryByRole('button', { name: /to cart/ })).toBeNull();
    useAuthStore.setState({ user: { id: 'u2' } as never, role: 'farmer' });
    await rerender(<ListingCard listing={{ ...baseListing, availability: 'out_of_stock' }} onPress={() => {}} />);
    expect(screen.queryByRole('button', { name: /to cart/ })).toBeNull();
  });

  it('saves to and removes from the buyer\'s wishlist on the account', async () => {
    useAuthStore.setState({ user: { id: 'b1' } as never, role: 'buyer' });
    (fetchWishlist as jest.Mock).mockResolvedValue([]);
    (setWishlisted as jest.Mock).mockImplementation(async (_id: string, saved: boolean) => {
      (fetchWishlist as jest.Mock).mockResolvedValue(saved ? [baseListing] : []);
    });
    await renderWithQuery(<ListingCard listing={baseListing} onPress={() => {}} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Save DAP Fertilizer 50kg to your wishlist' }));
    await waitFor(() => expect(setWishlisted).toHaveBeenCalledWith('l1', true));
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove DAP Fertilizer 50kg from your wishlist' }));
    await waitFor(() => expect(setWishlisted).toHaveBeenLastCalledWith('l1', false));
  });

  it('moves a list kept on the phone to the account once, then drops it from the phone', async () => {
    useAuthStore.setState({ user: { id: 'b1' } as never, role: 'buyer' });
    (fetchWishlist as jest.Mock).mockResolvedValue([]);
    (mergeWishlist as jest.Mock).mockResolvedValue(undefined);
    useWishlistStore.setState({
      byUser: { b1: [{ listingId: 'old', title: 'Old', price: 1, unit: 'kg', image: null, sellerName: null }] },
    });
    await renderWithQuery(
      <>
        <ListingCard listing={baseListing} onPress={() => {}} />
        <ListingCard listing={{ ...baseListing, id: 'l2' }} onPress={() => {}} />
      </>,
    );
    await waitFor(() => expect(useWishlistStore.getState().byUser.b1 ?? []).toHaveLength(0));
    expect(mergeWishlist).toHaveBeenCalledTimes(1);
    expect(mergeWishlist).toHaveBeenCalledWith(['old']);
  });

  // A card says stock only when it changes what the buyer can do (U2); the listing page says it in every case (A4).
  it.each([
    ['low_stock', 'Low stock'],
    ['out_of_stock', 'Out of stock'],
  ] as const)('shows the %s stock word', async (availability, word) => {
    await renderWithQuery(<ListingCard listing={{ ...baseListing, availability }} onPress={() => {}} />);
    expect(screen.getByText(word)).toBeTruthy();
  });

  it.each(['in_stock', 'unknown'] as const)('shows no stock word when the listing is %s', async availability => {
    await renderWithQuery(<ListingCard listing={{ ...baseListing, availability }} onPress={() => {}} />);
    expect(screen.queryByText(/stock/i)).toBeNull();
  });

  it('shows no stock word when the API sent none (the moderation list)', async () => {
    await renderWithQuery(<ListingCard listing={baseListing} onPress={() => {}} />);
    expect(screen.queryByText(/stock/i)).toBeNull();
  });

  it('calls onPress when tapped', async () => {
    const onPress = jest.fn();
    await renderWithQuery(<ListingCard listing={baseListing} onPress={onPress} />);
    fireEvent.press(screen.getByText('DAP Fertilizer 50kg'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
