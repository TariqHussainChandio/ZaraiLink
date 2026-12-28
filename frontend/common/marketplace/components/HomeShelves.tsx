// What the market puts on a home screen (U3): banners, categories and rows of listings.
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { APP_TABS, MARKETPLACE_ROUTES } from '../../constants/routes';
import { navigateInTab } from '../../../navigation/navigateInTab';
import type { HomeStackParamList } from '../../../navigation/stacks/HomeNavigator';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../../state/authStore';
import { useMarketplaceStore } from '../../../state/marketplaceStore';
import { useRecentlyViewed } from '../../../state/recentlyViewedStore';
import { useBanners, useCategories, useHomeRows, useListingsByIds } from '../hooks/marketplace';
import { useMarketplaceText } from '../i18n/translations';
import { BannerStrip } from './BannerStrip';
import { CategoryStrip } from './CategoryStrip';
import { ListingRail } from './ListingRail';

const NONE: string[] = [];

/** Every row is real: the newest listings, the most viewed, the ones in the reader's city, what this account looked at
 * and what it bought before. A row with nothing in it is not drawn, and a failed load leaves the rest of the home as it
 * is (the home's own figures say when the server cannot be reached). */
export function HomeShelves({ boughtIds = NONE }: { boughtIds?: string[] }) {
  const t = useMarketplaceText();
  const city = useAuthStore(state => state.profile?.city ?? null);
  const tabs = useAppTabNavigation();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const banners = useBanners().data ?? [];
  const categories = useCategories().data ?? [];
  const rows = useHomeRows(city).data;
  const viewed = useListingsByIds(useRecentlyViewed());
  const bought = useListingsByIds(boughtIds);
  const setFilters = useMarketplaceStore(state => state.setFilters);
  const resetFilters = useMarketplaceStore(state => state.resetFilters);

  const open = (listingId: string) => navigation.navigate(MARKETPLACE_ROUTES.ListingDetail, { listingId });
  // The market tab, showing this category and nothing left over from an earlier search.
  const openCategory = (categoryId: string) => {
    resetFilters();
    setFilters({ categoryId });
    navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.Browse);
  };

  return (
    <>
      <BannerStrip banners={banners} onOpenCategory={openCategory} />
      <CategoryStrip categories={categories} onOpen={openCategory} />
      <ListingRail title={t('home.buyAgain')} items={bought} onOpen={open} />
      <ListingRail title={t('home.newest')} items={rows?.newest ?? []} onOpen={open} />
      <ListingRail title={t('home.popular')} items={rows?.popular ?? []} onOpen={open} />
      {city ? <ListingRail title={t('home.nearby', { city })} items={rows?.nearby ?? []} onOpen={open} /> : null}
      <ListingRail title={t('home.recent')} items={viewed} onOpen={open} />
    </>
  );
}
