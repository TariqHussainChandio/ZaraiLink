// The seller's own listings, with a button to add one.
import { Package } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, ListGroup, ListRow, QueryState, ScreenScaffold, StatusBadge, Photo } from '../../components';
import { APP_TABS, MARKETPLACE_ROUTES } from '../../constants/routes';
import { useMyListings } from '../hooks/marketplace';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';
import { formatAmount, formatRs } from '../../../utils/money';
import { useUnitLabel } from '../../reference-data';

/** Shared by the farmer's "My listings" and the dealer's "Products": both are the same need, the seller's own listings,
 * reached from different home screens. A row opens the listing inside the Market tab, under that tab's own first
 * screen (MK-01), so Back and the tab both work. */
export function MyListingsScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const unitLabel = useUnitLabel();
  const userId = useAuthStore(state => state.user?.id);
  const tabs = useAppTabNavigation();
  const query = useMyListings(userId);
  const listings = query.data ?? [];
  // Opens the create listing form in the marketplace tab.
  const newListing = () => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.CreateListing);

  return (
    <ScreenScaffold onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <QueryState
        query={query}
        failureTitle={t('mine.loadFailed')}
        isEmpty={listings.length === 0}
        empty={{ title: t('mine.empty'), description: t('mine.emptyDescription'), icon: Package, actionLabel: t('shared.newListing'), onAction: newListing }}
      >
        <View style={styles.add}>
          <Button label={t('shared.newListing')} variant="secondary" size="sm" fullWidth={false} onPress={newListing} />
        </View>
        <ListGroup>
          {listings.map(item => (
            <ListRow
              key={item.id}
              title={item.title}
              meta={t('mine.meta', { price: formatRs(item.price), unit: unitLabel(item.unit), quantity: formatAmount(item.quantity) })}
              status={<StatusBadge kind="listing" status={item.status} />}
              leading={
                item.images[0] ? (
                  // Decorative: the row's title names the listing, so TalkBack skips the picture.
                  <Photo
                    uri={item.images[0]}
                    style={styles.thumb}
                    accessible={false}
                    importantForAccessibility="no"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <View style={styles.thumb} />
                )
              }
              onPress={() => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.ListingDetail, { listingId: item.id, manage: true })}
            />
          ))}
        </ListGroup>
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, radius, size }: Theme) {
  return StyleSheet.create({
    add: { alignItems: 'flex-start' },
    thumb: { width: size.thumb, height: size.thumb, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
  });
}
