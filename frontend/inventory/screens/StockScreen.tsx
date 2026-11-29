// Inventory: stock at the selected location, with the stock operation buttons.
import { FlashList } from '@shopify/flash-list';
import { Boxes, MapPin } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { EmptyState, ScreenState, StatusBadge } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { QuickActions } from '../../common/components/dashboards/QuickActions';
import { type Theme, useTheme } from '../../theme';
import { formatQuantity, stockStatus } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { SpokenRow } from '../components/SpokenRow';
import { useLocations, useStock } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useLookups } from '../hooks/lookups';
import { useInventoryText } from '../i18n/translations';
import type { StockOperation } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** The stock at the location chosen in the app bar, and the four operations that change it (SRDS §22–§23). */
export function StockScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Stock>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { location } = useSelectedLocation();
  const locations = useLocations();
  const result = useStock(location?.id ?? null);
  const { data, refetch, isRefetching } = result;
  const { productById } = useLookups();

  // The stock rows of this location.
  const rows = useMemo(
    () =>
      (data ?? [])
        .map(level => ({ level, product: productById.get(level.product_id) }))
        .sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? '')),
    [data, productById],
  );

  // Opens the form of a stock operation.
  const operate = (operation: StockOperation) => navigation.navigate(INVENTORY_ROUTES.Operation, { operation });

  // Stock is kept per location, so with none chosen there is nothing to read: the stock query stays disabled, and
  // without this the screen would show its skeleton for ever.
  if (!location) {
    return (
      <View style={styles.screen}>
        {locations.data === undefined ? (
          <ScreenState query={locations} errorTitle={t('stock.locationsError')} />
        ) : (
          <EmptyState
            icon={MapPin}
            title={t('stock.noLocationTitle')}
            description={t('stock.noLocationDescription')}
            actionLabel={t('stock.addLocation')}
            onAction={() => navigation.navigate(INVENTORY_ROUTES.LocationForm, {})}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlashList
        data={data ? rows : []}
        keyExtractor={row => `${row.level.product_id}-${row.level.location_id}`}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Section title={t('stock.operations')}>
              <QuickActions
                actions={[
                  { label: t('operations.in'), onPress: () => operate('in') },
                  { label: t('operations.out'), onPress: () => operate('out') },
                  { label: t('operations.adjust'), onPress: () => operate('adjust') },
                  { label: t('operations.transfer'), onPress: () => operate('transfer') },
                ]}
              />
            </Section>
            <Text style={styles.overline}>{t('stock.stockAt', { name: location.name })}</Text>
          </View>
        }
        renderItem={({ item: { level, product } }) => (
          <SpokenRow
            label={[
              product?.name ?? t('shared.product'),
              statusMeta('stock', stockStatus(level.quantity, product?.reorder_threshold ?? 0)).label,
              formatQuantity(level.quantity, product?.unit),
              product?.sku,
            ]
              .filter(Boolean)
              .join(', ')}
            title={product?.name ?? t('shared.product')}
            meta={product ? product.sku : undefined}
            trailing={
              <View style={styles.end}>
                <Text style={styles.figure}>{formatQuantity(level.quantity, product?.unit)}</Text>
                <StatusBadge
                  kind="stock"
                  status={stockStatus(level.quantity, product?.reorder_threshold ?? 0)}
                  size="sm"
                />
              </View>
            }
            onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: level.product_id })}
          />
        )}
        ListEmptyComponent={
          data ? (
            <EmptyState
              icon={Boxes}
              title={t('stock.emptyTitle')}
              description={t('stock.emptyDescription')}
            />
          ) : (
            <ScreenState query={result} errorTitle={t('stock.error')} />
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
    header: { gap: theme.space[4], marginBottom: theme.space[2] },
    end: { alignItems: 'flex-end' as const, gap: theme.space[1] },
  };
}
