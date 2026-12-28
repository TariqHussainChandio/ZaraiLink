// Wishlist screen: the listings the buyer saved, from their account.
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Heart } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { QueryState, ScreenScaffold } from '../../common/components';
import { APP_TABS, MARKETPLACE_ROUTES } from '../../common/constants/routes';
import { ListingCard, useWishlist } from '../../common/marketplace';
import { navigateInTab } from '../../navigation/navigateInTab';
import type { HomeStackParamList } from '../../navigation/stacks/HomeNavigator';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../theme';
import { useBuyerText } from '../i18n/translations';

/** The buyer's saved listings (D20), kept on the account since U2 so they follow it to another phone. Each card shows
 * the listing as it is now; its heart takes it off the list. */
export function WishlistScreen() {
  const theme = useTheme();
  const t = useBuyerText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabs = useAppTabNavigation();
  const { query } = useWishlist();
  const items = query.data ?? [];

  return (
    <ScreenScaffold onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <QueryState
        query={query}
        skeleton="cards"
        failureTitle={t('wishlist.loadFailed')}
        isEmpty={items.length === 0}
        empty={{
          title: t('wishlist.emptyTitle'),
          description: t('wishlist.emptyDescription'),
          icon: Heart,
          actionLabel: t('wishlist.browse'),
          onAction: () => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.Browse),
        }}
      >
        <Text style={styles.count}>{t('wishlist.count', { count: items.length })}</Text>
        <View style={styles.grid}>
          {items.map(item => (
            <View key={item.id} style={styles.cell}>
              <ListingCard listing={item} onPress={() => navigation.navigate(MARKETPLACE_ROUTES.ListingDetail, { listingId: item.id })} />
            </View>
          ))}
        </View>
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, typography, components }: Theme) {
  return StyleSheet.create({
    count: { ...typography.caption, color: colors.ink2 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: components.grid.half },
  });
}
