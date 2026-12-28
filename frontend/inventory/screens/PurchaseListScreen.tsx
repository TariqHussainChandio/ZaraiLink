// Inventory: list of purchases, filterable by status.
import { FlashList } from '@shopify/flash-list';
import { ClipboardList, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Button, ChipRow, EmptyState, ScreenState, StatusBadge } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { type Theme, useTheme } from '../../theme';
import { formatDate } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { usePurchases, useSuppliers } from '../hooks/inventory';
import { useInventoryText } from '../i18n/translations';
import type { PurchaseStatus } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// Status filter choices.
type Filter = PurchaseStatus | 'all';

const FILTERS: readonly Filter[] = ['all', 'draft', 'part_received', 'received', 'cancelled'];

/** Purchases from suppliers (SRDS §23): drafts waiting for the goods, and the ones received into stock. */
export function PurchaseListScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Purchases>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [filter, setFilter] = useState<Filter>('all');
  const result = usePurchases(filter === 'all' ? null : filter);
  const { data, refetch, isRefetching } = result;
  const suppliers = useSuppliers();
  // The status chips: "All", then the purchase statuses in the shared vocabulary's words.
  const filters = useMemo(
    () =>
      FILTERS.map(value => ({
        value,
        label: value === 'all' ? t('purchaseList.filters.all') : statusMeta('purchase', value).label,
      })),
    [t],
  );
  // Supplier names by id.
  const supplierName = useMemo(
    () => new Map((suppliers.data ?? []).map(supplier => [supplier.id, supplier.name])),
    [suppliers.data],
  );

  return (
    <View style={styles.screen}>
      <FlashList
        data={data ?? []}
        keyExtractor={purchase => purchase.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button label={t('purchaseList.new')} icon={Plus} onPress={() => navigation.navigate(INVENTORY_ROUTES.PurchaseForm)} />
            <ChipRow options={filters} value={filter} onChange={setFilter} />
          </View>
        }
        renderItem={({ item: purchase }) => {
          const title =
            purchase.reference || (purchase.supplier_id ? supplierName.get(purchase.supplier_id) : null) || t('shared.purchase');
          const facts = [
            formatDate(purchase.purchased_on),
            purchase.supplier_id ? supplierName.get(purchase.supplier_id) : null,
            t('purchaseList.lines', { count: purchase.items?.length ?? 0 }),
          ].filter(Boolean);
          return (
          <SpokenRow
            label={[title, statusMeta('purchase', purchase.status).label, ...facts].join(', ')}
            title={title}
            meta={facts.join(' · ')}
            trailing={<StatusBadge kind="purchase" status={purchase.status} size="sm" />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.PurchaseDetail, { purchaseId: purchase.id })}
          />
          );
        }}
        ListEmptyComponent={
          data ? (
            <EmptyState
              icon={ClipboardList}
              title={t('purchaseList.emptyTitle')}
              description={t('purchaseList.emptyDescription')}
            />
          ) : (
            <ScreenState query={result} errorTitle={t('purchaseList.error')} />
          )
        }
      />
    </View>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return {
    ...makeScreenStyles(theme),
    list: { padding: theme.space[4], paddingBottom: theme.space[12] },
    header: { gap: theme.space[3], marginBottom: theme.space[3] },
  };
}
