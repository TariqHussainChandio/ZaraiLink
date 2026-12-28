// Admin: every order on the platform, filterable by status.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ChipRow, QueryState, ScreenScaffold, TextField, type ChipOption } from '../../common/components';
import { OrderCard, type OrderStatus } from '../../common/orders';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import { statusMeta } from '../../common/constants/status';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { LoadMore } from '../components/LoadMore';
import { useOrderPages } from '../hooks/admin';
import { orderNumberLabel } from '../../common/orders';
import { useAdminText } from '../i18n/translations';

type Filter = OrderStatus | 'all' | 'overdue';

const FILTER_STATUSES: OrderStatus[] = ['awaiting_payment', 'pending', 'confirmed', 'dispatched', 'delivered', 'delivery_failed', 'completed', 'disputed', 'returned', 'cancelled'];

/**
 * Platform-wide order overview: every order, not scoped to a buyer or seller. The Overview's "Disputes" tile opens it
 * filtered to disputed orders, and that filter runs in the database (/admin/orders?status=disputed), so no disputed order
 * is missed past the first page. Overdue (open and unmoved for 3 days) is filtered there too. The API filters on nothing else, so the search and the other status chips look through
 * the pages already loaded.
 */
export function PlatformOrdersScreen({ route }: Partial<AdminScreenProps<typeof ADMIN_HOME_ROUTES.Orders>>) {
  const navigation = useNavigation<AdminScreenProps<typeof ADMIN_HOME_ROUTES.Orders>['navigation']>();
  const t = useAdminText();
  // Built at render so the shared status words follow the language.
  const filterOptions: ChipOption<Filter>[] = [
    { value: 'all', label: t('orders.all') },
    { value: 'overdue', label: t('orders.overdue') },
    ...FILTER_STATUSES.map(status => ({ value: status, label: statusMeta('order', status).label })),
  ];
  const requested = route?.params?.status;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>(requested ?? 'all');

  // A tile pressed while this screen is open brings a new param; the filter follows it (adjusted during render, not in
  // an effect, so the list never draws once with the old filter).
  const [seenRequest, setSeenRequest] = useState(requested);
  if (requested !== seenRequest) {
    setSeenRequest(requested);
    if (requested) setFilter(requested);
  }

  const needle = search.trim().toLowerCase();
  const serverStatus = filter === 'disputed' ? 'disputed' : undefined;
  const overdue = filter === 'overdue';
  const query = useOrderPages(serverStatus, needle.length > 0 || (filter !== 'all' && !overdue && serverStatus === undefined), overdue);
  const { rows, refetch } = query;

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const shown = rows.filter(order => {
    if (filter !== 'all' && filter !== 'overdue' && order.status !== filter) return false;
    if (!needle) return true;
    const haystack = [order.buyer?.full_name, order.seller?.full_name, orderNumberLabel(order.order_number), ...order.order_items.map(item => item.title ?? item.listing?.title)].join(' ').toLowerCase();
    return haystack.includes(needle);
  });

  return (
    <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
      <TextField label={t('orders.find')} placeholder={t('orders.findPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} />
      <ChipRow options={filterOptions} value={filter} onChange={setFilter} />
      <QueryState
        query={query}
        failureTitle={t('orders.failed')}
        isEmpty={shown.length === 0 && !query.hasNextPage && !query.isFetching}
        empty={
          needle || filter !== 'all'
            ? { title: t('orders.noMatchTitle'), description: t('orders.noMatchHint') }
            : { title: t('orders.emptyTitle'), description: t('orders.emptyHint') }
        }
      >
        {shown.map(order => (
          <OrderCard
            key={order.id}
            order={order}
            counterpartyName={t('orders.parties', {
              buyer: order.buyer?.full_name || t('orders.unknownBuyer'),
              seller: order.seller?.full_name || t('orders.unknownSeller'),
            })}
            onPress={() => navigation.navigate(ADMIN_HOME_ROUTES.OrderDetail, { orderId: order.id })}
          />
        ))}
        <LoadMore
          hasMore={!!query.hasNextPage}
          loading={query.isFetchingNextPage}
          onLoadMore={() => query.fetchNextPage()}
          noun={t('orders.noun')}
        />
      </QueryState>
    </ScreenScaffold>
  );
}

