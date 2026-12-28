import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { BrowseScreen } from './BrowseScreen';
import { fetchListings } from '../services/listingsService';
import { useAuthStore } from '../../../state/authStore';
import { useMarketplaceStore } from '../../../state/marketplaceStore';
import type { ListingWithRelations } from '../types/marketplace';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

jest.mock('../services/listingsService', () => ({
  fetchListings: jest.fn(),
  fetchCategories: jest.fn().mockResolvedValue([]),
  fetchCrops: jest.fn().mockResolvedValue([]),
}));

const mockFetchListings = fetchListings as jest.Mock;

const listing = (overrides: Partial<ListingWithRelations> = {}): ListingWithRelations => ({
  id: 'listing-1',
  owner_id: 'owner-1',
  inventory_product_id: null,
  category_id: null,
  title: 'Wheat seeds',
  description: null,
  price: 1500,
  unit: 'kg',
  quantity: 50,
  images: [],
  status: 'active',
  crop_compatibility: [],
  brand: null,
  condition: 'like_new',
  location: null,
  seller_role: 'farmer',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  category: null,
  owner: null,
  ...overrides,
});

const navigation = { navigate: jest.fn(), setOptions: jest.fn() } as unknown as MarketplaceScreenProps<'Browse'>['navigation'];

beforeEach(async () => {
  await i18n.changeLanguage('ur');
  mockFetchListings.mockReset();
  useAuthStore.setState({ role: 'buyer' } as never);
  useMarketplaceStore.setState({
    filters: { categoryId: null, search: '', minPrice: null, maxPrice: null, city: null, cropName: null, sort: 'newest' },
  });
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('BrowseScreen in Urdu (D21)', () => {
  it('says the market is empty in Urdu, with the search box in Urdu', async () => {
    mockFetchListings.mockResolvedValue([]);
    await renderWithQuery(<BrowseScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByText('ابھی کچھ درج نہیں')).toBeTruthy();
    expect(screen.getByText('جلد دوبارہ دیکھیں۔ نئے اشتہار یہاں نظر آئیں گے۔')).toBeTruthy();
    expect(screen.getByLabelText('منڈی میں تلاش کریں')).toBeTruthy();
  });

  it('keeps the price in Western digits with Rs, the unit and the title as data, and the rating in Urdu', async () => {
    mockFetchListings.mockResolvedValue([listing({ rating_avg: 4.5, rating_count: 2 })]);
    await renderWithQuery(<BrowseScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByText('Wheat seeds')).toBeTruthy();
    // The card's spoken label: the title as typed, the price with Western digits, "per" in Urdu, and the stars read in Urdu.
    expect(screen.getByLabelText(/Rs 1,500 فی kg/)).toBeTruthy();
    expect(screen.getByLabelText(/2 تبصروں سے 5 میں سے 4\.5/)).toBeTruthy();
  });
});
