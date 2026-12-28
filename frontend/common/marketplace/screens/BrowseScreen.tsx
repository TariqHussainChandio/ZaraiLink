// Marketplace browse screen: filters and a paged grid of listings.
import { SearchX, Store } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Button, QueryState, ScreenScaffold, Spinner } from '../../components';
import { FilterBar } from '../components/FilterBar';
import { ListingCard } from '../components/ListingCard';
import { MARKETPLACE_ROUTES } from '../../constants/routes';
import { useListings } from '../hooks/marketplace';
import { useAuthStore } from '../../../state/authStore';
import { useMarketplaceStore } from '../../../state/marketplaceStore';
import { useTheme, type Theme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';
import type { ListingWithRelations } from '../types/marketplace';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';

/** The market: a two-column grid people scan for price. Each card leads with its price, then the name and who sells
 * it. Search waits for typing to stop, the old grid stays until the new one arrives, and a list that is empty says whether
 * that is because of the filters. */
export function BrowseScreen({ navigation }: MarketplaceScreenProps<'Browse'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const role = useAuthStore(state => state.role);
  const canSell = role === 'farmer' || role === 'dealer';
  const { filters, setFilters, resetFilters } = useMarketplaceStore();
  const [pulling, setPulling] = useState(false);

  // The API filters built from the current filter state.
  const params = useMemo(
    () => ({
      categoryId: filters.categoryId ?? undefined,
      search: filters.search || undefined,
      minPrice: filters.minPrice ?? undefined,
      maxPrice: filters.maxPrice ?? undefined,
      city: filters.city ?? undefined,
      sort: filters.sort === 'newest' ? undefined : filters.sort,
    }),
    [filters],
  );
  const query = useListings(params);
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, refetch } = query;
  const listings = useMemo(() => data?.pages.flat() ?? [], [data]);
  const filtered = Object.entries(params).some(([key, value]) => key !== 'sort' && value !== undefined);

  // A new search, filter or order is a new list, read from its top: once its results are in, go there.
  const list = useRef<FlashListRef<ListingWithRelations>>(null);
  const waiting = query.isPlaceholderData;
  useEffect(() => {
    if (!waiting) list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [params, waiting]);

  // Pull to refresh: reloads the listings.
  const onRefresh = async () => {
    setPulling(true);
    await refetch();
    setPulling(false);
  };

  // Loads the next page when the list nears its end.
  const onEndReached = () => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) fetchNextPage();
  };

  // Opens the create listing form.
  const newListing = () => navigation.navigate(MARKETPLACE_ROUTES.CreateListing);

  return (
    <ScreenScaffold scroll={false} contentStyle={styles.column}>
      <FilterBar
        search={filters.search}
        onSearchChange={search => setFilters({ search })}
        minPrice={filters.minPrice}
        maxPrice={filters.maxPrice}
        city={filters.city}
        categoryId={filters.categoryId}
        sort={filters.sort}
        onApplyMoreFilters={setFilters}
      />
      <View style={styles.results}>
        <QueryState
          query={query}
          skeleton="cards"
          failureTitle={t('browse.loadFailed')}
          isEmpty={listings.length === 0}
          empty={
            filtered
              ? { title: t('browse.noMatch'), description: t('browse.noMatchDescription'), icon: SearchX, actionLabel: t('shared.clearFilters'), onAction: resetFilters }
              : canSell
                ? { title: t('browse.nothingListed'), description: t('browse.sellerEmpty'), icon: Store, actionLabel: t('shared.newListing'), onAction: newListing }
                : { title: t('browse.nothingListed'), description: t('browse.buyerEmpty'), icon: Store }
          }
        >
          <FlashList
            ref={list}
            data={listings}
            // On by default, it holds the rows in view when the order changes, so "Top rated" looked like it did nothing.
            maintainVisibleContentPosition={{ disabled: true }}
            keyExtractor={item => item.id}
            numColumns={2}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} />}
            onEndReachedThreshold={0.4}
            onEndReached={onEndReached}
            renderItem={({ item }) => (
              <ListingCard listing={item} onPress={() => navigation.navigate(MARKETPLACE_ROUTES.ListingDetail, { listingId: item.id })} />
            )}
            ListFooterComponent={
              isFetchingNextPage ? (
                <Spinner />
              ) : isFetchNextPageError ? (
                <View style={styles.more}>
                  <Button label={t('browse.loadMoreFailed')} variant="secondary" fullWidth={false} onPress={() => fetchNextPage()} />
                </View>
              ) : null
            }
          />
        </QueryState>
      </View>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    // The grid fills the screen under the filters; the scaffold's gap between sections would push it down.
    column: { gap: 0 },
    results: { flex: 1 },
    list: { paddingBottom: space[6] },
    more: { alignItems: 'center', padding: space[4] },
  });
}
