import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { ListingDetailScreen } from './ListingDetailScreen';
import { Share } from 'react-native';
import {
  fetchListingById,
  fetchRelatedListings,
  fetchSellerSummary,
  fetchWishlist,
  recordListingView,
} from '../services/listingsService';
import { findOrCreateConversation } from '../../messaging/services/messagingService';
import { fetchReviewsForListing } from '../../reviews/services/reviewsService';
import { useAuthStore } from '../../../state/authStore';
import { formatRs } from '../../../utils/money';
import { useCartStore } from '../../../state/cartStore';
import { APP_TABS, MARKETPLACE_ROUTES, MESSAGING_ROUTES } from '../../constants/routes';
import type { ListingWithRelations } from '../types/marketplace';
import type { ReviewWithBuyer } from '../../reviews/types/reviews';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

const mockTabNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({
      getParent: () => ({ navigate: mockTabNavigate }),
    }),
  };
});

jest.mock('../services/listingsService', () => ({
  fetchListingById: jest.fn(),
  recordListingView: jest.fn(),
  fetchRelatedListings: jest.fn(),
  fetchSellerSummary: jest.fn(),
  fetchWishlist: jest.fn(),
  mergeWishlist: jest.fn(),
  setWishlisted: jest.fn(),
}));
jest.mock('../../messaging/services/messagingService', () => ({
  findOrCreateConversation: jest.fn(),
}));
jest.mock('../../reviews/services/reviewsService', () => ({
  fetchReviewsForListing: jest.fn(),
}));

const mockFetchListingById = fetchListingById as jest.Mock;
const mockRecordListingView = recordListingView as jest.Mock;
const mockFindOrCreateConversation = findOrCreateConversation as jest.Mock;
const mockFetchReviewsForListing = fetchReviewsForListing as jest.Mock;

const listing = (overrides: Partial<ListingWithRelations> = {}): ListingWithRelations => ({
  id: 'listing-1',
  owner_id: 'seller-1',
  inventory_product_id: null,
  category_id: 'cat-1',
  title: 'Wheat seeds',
  description: 'Certified high-yield seeds',
  price: 100,
  unit: 'kg',
  quantity: 50,
  images: [],
  status: 'active',
  crop_compatibility: [],
  brand: null,
  condition: null,
  location: null,
  seller_role: 'farmer',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  category: { id: 'cat-1', name: 'Seeds', slug: 'seeds' },
  owner: { id: 'seller-1', full_name: 'Green Farms', avatar_url: null },
  ...overrides,
});

const review: ReviewWithBuyer = {
  id: 'review-1',
  order_id: 'order-1',
  consultation_id: null,
  listing_id: 'listing-1',
  seller_id: 'seller-1',
  buyer_id: 'buyer-1',
  rating: 5,
  comment: 'Great seeds',
  created_at: '2026-01-02T00:00:00.000Z',
  buyer: { id: 'buyer-1', full_name: 'Ali Khan', avatar_url: null },
};

function makeProps(manage?: boolean) {
  return {
    navigation: { navigate: jest.fn() },
    route: { params: { listingId: 'listing-1', manage } },
  } as unknown as MarketplaceScreenProps<'ListingDetail'>;
}

beforeEach(() => {
  mockFetchListingById.mockReset();
  mockRecordListingView.mockReset().mockResolvedValue(undefined);
  mockFindOrCreateConversation.mockReset();
  mockFetchReviewsForListing.mockReset().mockResolvedValue([]);
  mockTabNavigate.mockReset();
  useCartStore.setState({ items: [] });
  useAuthStore.setState({ user: null, role: 'buyer' });
  (fetchRelatedListings as jest.Mock).mockReset().mockResolvedValue({ same_seller: [], similar: [] });
  (fetchSellerSummary as jest.Mock).mockReset().mockResolvedValue(null);
  (fetchWishlist as jest.Mock).mockReset().mockResolvedValue([]);
});

describe('ListingDetailScreen', () => {
  it('loads and renders the listing with its price, seller, town and reviews', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ location: { country: 'Pakistan', province: 'Punjab', city: 'Sargodha' } }));
    mockFetchReviewsForListing.mockResolvedValue([review]);

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByRole('header', { name: 'Wheat seeds' })).toBeTruthy();
    expect(screen.getByLabelText('Rs 100, per kg')).toBeTruthy();
    expect(screen.getByText('Certified high-yield seeds')).toBeTruthy();
    expect(screen.getByText('Green Farms')).toBeTruthy();
    expect(screen.getAllByText(/Sargodha/).length).toBeGreaterThan(0);
    expect(screen.getByText('Ali Khan')).toBeTruthy();
    expect(mockRecordListingView).toHaveBeenCalledWith('listing-1');
  });

  it('shows every detail that is filled in: category, brand, condition and the crops it suits (MK-08)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ brand: 'Engro', condition: 'New', crop_compatibility: ['Wheat', 'Rice'] }));
    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    expect(await screen.findByText('Engro')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText('Wheat, Rice')).toBeTruthy();
    expect(screen.getByText('Seeds')).toBeTruthy();
  });

  it('names a seller whose name is empty as "Seller"', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ owner: { id: 'seller-1', full_name: '', avatar_url: null } }));
    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    expect(await screen.findByText('Seller')).toBeTruthy();
  });

  it('does not record a view for the listing owner', async () => {
    useAuthStore.setState({ user: { id: 'seller-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await screen.findByText('Wheat seeds');

    expect(mockRecordListingView).not.toHaveBeenCalled();
  });

  it('shows a Banner with the reason and "Try again" when loading fails, and recovers on retry (MK-03)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockRejectedValue(new Error('Network error'));

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    expect(await screen.findByText("Couldn't load this listing")).toBeTruthy();

    mockFetchListingById.mockResolvedValue(listing());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Wheat seeds')).toBeTruthy();
  });

  it('shows Edit listing to the owner who came from My listings, with no quantity or cart', async () => {
    useAuthStore.setState({ user: { id: 'seller-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    const props = makeProps(true);

    await renderWithQuery(<ListingDetailScreen {...props} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit listing' }));

    expect(props.navigation.navigate).toHaveBeenCalledWith(MARKETPLACE_ROUTES.EditListing, { listingId: 'listing-1' });
    expect(screen.queryByText(/Add to cart/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'One more kg' })).toBeNull();
    // An owner cannot cold-message people from their own listing (A5); they answer in the asker's thread.
    expect(screen.queryByRole('button', { name: 'Message seller' })).toBeNull();
  });

  it('offers the owner nothing to press when the listing was opened from anywhere else', async () => {
    useAuthStore.setState({ user: { id: 'seller-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByText('Wheat seeds')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit listing' })).toBeNull();
    expect(screen.queryByText(/Add to cart/)).toBeNull();
  });

  it('shows the stock word, never the listing quantity as stock (A4, SRDS §15)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ availability: 'low_stock' }));

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByText('Low stock')).toBeTruthy();
    expect(screen.queryByText(/50 kg available/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Add to cart · Rs 100' })).toBeTruthy();
  });

  it('offers no Add to cart for an out-of-stock listing, but still lets the buyer message the seller', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ availability: 'out_of_stock' }));

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByText('Out of stock')).toBeTruthy();
    expect(screen.queryByText(/Add to cart/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Message seller' })).toBeTruthy();
  });

  it('sets the quantity before adding: the bar shows the total, and the cart gets that many', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await screen.findByText('Wheat seeds');
    await fireEvent.press(screen.getByRole('button', { name: 'One more kg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'One more kg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add to cart · Rs 300' }));

    expect(useCartStore.getState().items).toEqual([expect.objectContaining({ listingId: 'listing-1', sellerId: 'seller-1', quantity: 3 })]);
  });

  it('takes a typed quantity: 50 is one entry, not 49 taps (MK-02)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await screen.findByText('Wheat seeds');
    await fireEvent.press(screen.getByRole('button', { name: '1 kg' }));
    const box = screen.getByLabelText('Number of kgs');
    await fireEvent.changeText(box, '50');
    await fireEvent(box, 'submitEditing');
    await fireEvent.press(screen.getByRole('button', { name: 'Add to cart · Rs 5,000' }));

    expect(useCartStore.getState().items[0]).toMatchObject({ quantity: 50 });
  });

  it('confirms with a snackbar that opens the cart, instead of a blocking alert (MK-15)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    const props = makeProps();

    await renderWithQuery(<ListingDetailScreen {...props} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add to cart · Rs 100' }));

    expect(await screen.findByText('1 × Wheat seeds added to cart')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'View cart' }));
    // A buyer has a Cart tab; other roles open the cart inside the market (below).
    expect(mockTabNavigate).toHaveBeenCalledWith(APP_TABS.Cart);
  });

  it('shows the delivery estimate, the seller\'s rating and size of shop, and the seller\'s specifications (U2)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(
      listing({ delivery_days: 3, rating_avg: 4.5, rating_count: 2, specifications: [{ label: 'Germination', value: '90%' }] }),
    );
    (fetchSellerSummary as jest.Mock).mockResolvedValue({ rating_avg: 4.2, rating_count: 5, active_listings: 7, member_since: '2026-01-01' });

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByText('Usually delivered in 3 days')).toBeTruthy();
    expect(screen.getByText('Germination')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(await screen.findByText('★ 4.2 (5) · 7 listings · See their shop')).toBeTruthy();
  });

  it('says nothing about delivery when the seller gave no estimate', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await screen.findByText('Wheat seeds');
    expect(screen.queryByText(/Usually delivered/)).toBeNull();
  });

  it('Buy now puts the chosen quantity in the cart and goes straight to it', async () => {
    useAuthStore.setState({ user: { id: 'farmer-1' } as never, role: 'farmer' });
    mockFetchListingById.mockResolvedValue(listing());
    const props = makeProps();
    await renderWithQuery(<ListingDetailScreen {...props} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Buy now' }));
    expect(useCartStore.getState().items).toEqual([expect.objectContaining({ listingId: 'listing-1', quantity: 1 })]);
    expect(props.navigation.navigate).toHaveBeenCalledWith(MARKETPLACE_ROUTES.Cart);
  });

  it('lists more from the seller and similar listings, and opens one on top of this page', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    (fetchRelatedListings as jest.Mock).mockResolvedValue({
      same_seller: [listing({ id: 'listing-2', title: 'Maize seeds' })],
      similar: [listing({ id: 'listing-3', title: 'Rice seeds', owner_id: 'seller-2' })],
    });
    const push = jest.fn();
    const props = makeProps();
    Object.assign(props.navigation, { push });

    await renderWithQuery(<ListingDetailScreen {...props} />);

    expect(await screen.findByRole('header', { name: 'More from this seller' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Similar listings' })).toBeTruthy();
    await fireEvent.press(screen.getByText('Rice seeds'));
    expect(push).toHaveBeenCalledWith(MARKETPLACE_ROUTES.ListingDetail, { listingId: 'listing-3' });
  });

  it('shares the name, price and town', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ location: { country: null, province: null, city: 'Okara' } }));
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Share this listing' }));
    expect(share).toHaveBeenCalledWith({ message: `Wheat seeds · ${formatRs(100)} per kg · Okara · on ZaraiLink` });
    share.mockRestore();
  });

  it('shows every photo in a pager ("1 of 3") and opens them full screen (MK-07)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing({ images: ['https://img/1.jpg', 'https://img/2.jpg', 'https://img/3.jpg'] }));

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);

    expect(await screen.findByText('1 of 3', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('imagebutton', { name: 'Photo 1 of 3' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Photo 1 of 3' }));
    expect(await screen.findByRole('button', { name: 'Close photos' })).toBeTruthy();
  });

  it('shows the first three reviews and the rest on request', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    mockFetchReviewsForListing.mockResolvedValue(
      Array.from({ length: 5 }, (_, n) => ({ ...review, id: `review-${n}`, buyer: { id: `b${n}`, full_name: `Buyer ${n}`, avatar_url: null } })),
    );

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    expect(await screen.findByText('Buyer 2')).toBeTruthy();
    expect(screen.queryByText('Buyer 3')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 5 reviews' }));
    expect(screen.getByText('Buyer 4')).toBeTruthy();
  });

  it('starts a conversation with the seller about this listing and opens Chat on top of the conversation list (MK-01, A5)', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    mockFindOrCreateConversation.mockResolvedValue({ id: 'conversation-1' });

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Message seller' }));

    expect(mockFindOrCreateConversation).toHaveBeenCalledWith('seller-1', { type: 'listing', id: 'listing-1' });
    await waitFor(() =>
      expect(mockTabNavigate).toHaveBeenCalledWith(APP_TABS.Messages, {
        screen: MESSAGING_ROUTES.Chat,
        initial: false,
        params: { conversationId: 'conversation-1', otherUserName: 'Green Farms' },
      }),
    );
  });
  it('shows the refusal and stays put when the conversation cannot be opened', async () => {
    useAuthStore.setState({ user: { id: 'buyer-1' } as never });
    mockFetchListingById.mockResolvedValue(listing());
    mockFindOrCreateConversation.mockRejectedValue(new Error('Your account cannot send messages right now.'));

    await renderWithQuery(<ListingDetailScreen {...makeProps()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Message seller' }));

    expect(await screen.findByText(/Your account cannot send messages right now\./)).toBeTruthy();
    expect(mockTabNavigate).not.toHaveBeenCalled();
  });
});
