// Order history: purchases or sales, split into open, completed and cancelled.
import { useFocusEffect } from '@react-navigation/native';
import { ClipboardList } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ChipRow, type ChipOption, QueryState, ScreenScaffold } from '../../components';
import { OrderCard } from '../components/OrderCard';
import { APP_TABS, MARKETPLACE_ROUTES, ORDERS_ROUTES } from '../../constants/routes';
import { useOrderCounts, useOrders } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import type { OrderStatus } from '../types/orders';
import { useAuthStore } from '../../../state/authStore';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';

// Which side (purchases or sales) and which group of orders is shown.
type Segment = 'buyer' | 'seller';
type Bucket = 'open' | 'completed' | 'cancelled';

const SEGMENTS: Segment[] = ['buyer', 'seller'];
const BUCKETS: Bucket[] = ['open', 'completed', 'cancelled'];

// Which list an order belongs in. Open is everything still moving, and a dispute is still unsettled; Cancelled is every
// way an order ended without goods changing hands.
const BUCKET_OF: Record<OrderStatus, Bucket> = {
  awaiting_payment: 'open',
  pending: 'open',
  confirmed: 'open',
  processing: 'open',
  ready: 'open',
  dispatched: 'open',
  delivered: 'open',
  disputed: 'open',
  delivery_failed: 'open',
  returned: 'cancelled',
  completed: 'completed',
  refunded: 'completed',
  cancelled: 'cancelled',
  rejected: 'cancelled',
  expired: 'cancelled',
  payment_failed: 'cancelled',
};

// Lists the user's orders and opens one when tapped.
export function OrderHistoryScreen({ navigation }: OrdersScreenProps<'OrderHistory'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  // The chip labels, in the current language.
  const segments = useMemo<ChipOption<Segment>[]>(
    () => SEGMENTS.map(value => ({ value, label: t(value === 'buyer' ? 'history.purchases' : 'history.sales') })),
    [t],
  );
  const userId = useAuthStore(state => state.user?.id);
  const role = useAuthStore(state => state.role);
  const tabs = useAppTabNavigation();
  // Only sellers have sales; a buyer's second chip row was always empty (MK-20).
  const sells = role === 'farmer' || role === 'dealer';
  const [segment, setSegment] = useState<Segment>(sells ? 'seller' : 'buyer');
  const [bucket, setBucket] = useState<Bucket>('open');

  const query = useOrders(segment, !!userId);
  const { refetch } = query;
  const { data: counts, refetch: recount } = useOrderCounts(segment, !!userId);
  // A tab says how many it holds once the server has counted.
  const buckets = useMemo<ChipOption<Bucket>[]>(
    () =>
      BUCKETS.map(value => ({ value, label: t(`history.${value}`), count: counts?.[value] || undefined })),
    [t, counts],
  );
  // The orders in the chosen group.
  const orders = useMemo(() => (query.data ?? []).filter(order => BUCKET_OF[order.status] === bucket), [query.data, bucket]);

  useFocusEffect(
    useCallback(() => {
      refetch();
      recount();
    }, [refetch, recount]),
  );

  return (
    <ScreenScaffold scroll={false} contentStyle={styles.column}>
      {sells ? <ChipRow options={segments} value={segment} onChange={setSegment} /> : null}
      <ChipRow options={buckets} value={bucket} onChange={setBucket} />
      <View style={styles.results}>
        <QueryState
          query={query}
          failureTitle={t('history.loadFailed')}
          isEmpty={orders.length === 0}
          empty={{
            title: t(`history.empty.${segment}.${bucket}`),
            description: segment === 'buyer' ? t('history.buyerEmpty') : t('history.sellerEmpty'),
            icon: ClipboardList,
            ...(segment === 'buyer' && bucket === 'open'
              ? { actionLabel: t('shared.browse'), onAction: () => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.Browse) }
              : {}),
          }}
        >
          <FlashList
            data={orders}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={Gap}
            renderItem={({ item }) => (
              <OrderCard
                order={item}
                counterpartyName={(segment === 'buyer' ? item.seller?.full_name : item.buyer?.full_name) || t('history.notNamed')}
                onPress={() => navigation.navigate(ORDERS_ROUTES.OrderDetail, { orderId: item.id })}
              />
            )}
          />
        </QueryState>
      </View>
    </ScreenScaffold>
  );
}

// Spacer between order cards.
function Gap() {
  const { space } = useTheme();
  return <View style={{ height: space[3] }} />;
}

// Builds the styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    column: { gap: 0 },
    results: { flex: 1 },
    list: { paddingBottom: space[6] },
  });
}
