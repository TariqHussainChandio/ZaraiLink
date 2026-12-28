// Buyer dashboard: order figures, orders that need the buyer, and recent purchases.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  ListGroup,
  ListRow,
  ScreenScaffold,
  Skeleton,
  StatusBadge,
} from '../../common/components';
import { StatTile } from '../../common/components/dashboards/StatTile';
import {
  APP_TABS,
  HOME_ROUTES,
  ORDERS_ROUTES,
} from '../../common/constants/routes';
import {
  orderNeedsPayment,
  useOrders,
  type OrderWithItems,
} from '../../common/orders';
import { navigateInTab } from '../../navigation/navigateInTab';
import type { HomeStackParamList } from '../../navigation/stacks/HomeNavigator';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { HomeSearch, HomeShelves, useWishlist } from '../../common/marketplace';
import { useAuthStore } from '../../state/authStore';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { formatRs } from '../../utils/money';
import { useNameTitle } from '../../hooks/useNameTitle';
import { useBuyerText } from '../i18n/translations';

// Orders still moving towards the buyer; a rejected, expired or refunded order is over, not in progress.
const IN_PROGRESS = [
  'awaiting_payment',
  'pending',
  'confirmed',
  'processing',
  'ready',
  'dispatched',
  'delivered',
];
// The order list carries no payment record, so "waiting for payment" is the stage where the buyer can still pay
// (the same rule as `canPay` on the order screen). Disease Advisory is farmer-only: buyers get no entry into it here.
const AWAITING_PAYMENT = ['awaiting_payment', 'pending', 'confirmed'];

/** The buyer's home, a shop front (U3): search, what needs them (orders to pay, goods to confirm), the market's banners,
 * categories and rows, then their own figures and recent purchases. */
export function BuyerDashboardScreen() {
  // D20: the app bar names whose account this is.
  useNameTitle();
  const t = useBuyerText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const userId = useAuthStore(state => state.user?.id);
  const tabs = useAppTabNavigation();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const saved = useWishlist().query.data?.length;
  const ordersQuery = useOrders('buyer', !!userId);
  const {
    data: orders,
    isPending,
    isError,
    error,
    refetch,
    isRefetching,
  } = ordersQuery;

  // Coming back to the dashboard shows orders placed or updated elsewhere.
  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  const openOrder = (orderId: string) =>
    navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderDetail, {
      orderId,
    });
  const allOrders = () =>
    navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderHistory);

  // `orders` is undefined while loading or when the first load failed: figures are then unknown ("—"), never 0.
  const known = orders !== undefined;
  const toPay =
    orders?.filter(
      o => AWAITING_PAYMENT.includes(o.status) && orderNeedsPayment(o),
    ) ?? [];
  const toConfirm =
    orders?.filter(o => o.status === 'dispatched' || (o.status === 'delivered' && !o.received_at)) ?? [];
  const needsYou = [...toPay, ...toConfirm];
  const open = orders?.filter(o => IN_PROGRESS.includes(o.status)).length;

  // What this buyer has received before, newest first, offered again.
  const boughtIds = [
    ...new Set(
      (orders ?? [])
        .filter(o => o.status === 'completed')
        .flatMap(o => o.order_items.flatMap(item => (item.listing_id ? [item.listing_id] : []))),
    ),
  ].slice(0, 8);

  // One row in "Recent purchases": seller, items, total and status; opens the order.
  const purchaseRow = (order: OrderWithItems) => (
    <ListRow
      key={order.id}
      title={order.seller?.full_name || t('dashboard.unknownSeller')}
      meta={
        order.order_items
          .map(item => item.title ?? item.listing?.title)
          .filter(Boolean)
          .slice(0, 2)
          .join(', ') || undefined
      }
      trailing={<Text style={styles.price}>{formatRs(order.total)}</Text>}
      status={<StatusBadge kind="order" status={order.status} />}
      onPress={() => openOrder(order.id)}
    />
  );

  return (
    <ScreenScaffold
      onRefresh={refetch}
      refreshing={isRefetching && !isPending}
      testID="buyer-dashboard"
      header={<HomeSearch />}
    >
      {isError ? (
        <Banner
          tone="danger"
          title={t('dashboard.loadFailed')}
          actionLabel={t('dashboard.tryAgain')}
          onAction={refetch}
        >
          {errorMessage(error)}
        </Banner>
      ) : null}

      {/* What needs the buyer comes first; then the shop; their own figures and history close the page (U3). */}
      {!isPending && needsYou.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('dashboard.needsYou')}</Text>
          <ListGroup>
            {needsYou.map(order => (
              <ListRow
                key={order.id}
                title={order.seller?.full_name || t('dashboard.unknownSeller')}
                meta={order.status === 'dispatched' ? t('dashboard.confirmArrival') : t('dashboard.openToPay')}
                trailing={<Text style={styles.price}>{formatRs(order.total)}</Text>}
                status={<StatusBadge kind="order" status={order.status} />}
                onPress={() => openOrder(order.id)}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}

      <HomeShelves boughtIds={boughtIds} />

      {/* Every figure opens what it counts (D20). The wishlist is kept on the phone, so its count is always known. */}
      <View style={styles.tiles}>
        <StatTile
          label={t('dashboard.openOrders')}
          value={known ? open : null}
          onPress={allOrders}
        />
        <StatTile
          label={t('dashboard.purchases')}
          value={known ? orders.length : null}
          onPress={allOrders}
        />
        <StatTile
          label={t('dashboard.saved')}
          value={saved}
          onPress={() => navigation.navigate(HOME_ROUTES.Wishlist)}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          {t('dashboard.recentPurchases')}
        </Text>
        {isPending ? (
          <Skeleton style={styles.skeleton} />
        ) : !known ? null : orders.length === 0 ? (
          <Text style={styles.empty}>{t('dashboard.noPurchases')}</Text>
        ) : (
          <ListGroup>
            {orders.slice(0, 5).map(order => purchaseRow(order))}
          </ListGroup>
        )}
      </View>
    </ScreenScaffold>
  );
}

// Builds the dashboard's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    // Two tiles across, as on every dashboard (StatTile): Saved takes the next line instead of running off the screen.
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    section: { gap: space[2] },
    sectionTitle: { ...typography.title, color: colors.ink },
    price: { ...typography.price, color: colors.ink },
    empty: { ...typography.body, color: colors.ink2 },
    skeleton: { width: '100%', height: space[12] },
  });
}
