// Inventory: the goods, by picture and number, at the chosen place; also where new goods are added (D30).
import { FlashList } from '@shopify/flash-list';
import { Boxes, MapPin, Plus, Search, Table2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { Badge, Button, ChipRow, EmptyState, ScreenState, StatusBadge, TextField } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { type Theme, useTheme } from '../../theme';
import { formatQuantity, minimumAt, stockStatus } from '../components/format';
import { GoodsPicture } from '../components/GoodsPicture';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { useLocations, useProducts, useStock, useStockAlerts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

type Filter = 'all' | 'low' | 'out';
const FILTERS: readonly Filter[] = ['all', 'low', 'out'];

/** Every product with what the chosen place holds of it. A product that is finished stays listed, so the dealer sees
 * it is finished; an inactive one is listed only under "All", marked. */
export function StockScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Stock>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { location, locations: places } = useSelectedLocation();
  const locations = useLocations();
  const products = useProducts();
  const stock = useStock(location?.id ?? null);
  // With every place shown, a product is low when it is low anywhere, as Home and the alert centre say it.
  const alerts = useStockAlerts(!location);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const quantities = new Map((stock.data ?? []).map(level => [level.product_id, level.quantity]));
    const low = new Set((alerts.data ?? []).map(alert => alert.product_id));
    const names = new Map(places.map(place => [place.id, place.name]));
    const needle = query.trim().toLowerCase();
    return (products.data ?? [])
      .map(product => {
        if (location) {
          const quantity = quantities.get(product.id) ?? 0;
          return { product, quantity, meta: product.unit, status: stockStatus(quantity, minimumAt(product, location.id)) };
        }
        const quantity = product.total_quantity;
        const status: ReturnType<typeof stockStatus> =
          quantity <= 0 ? 'out_of_stock' : low.has(product.id) ? 'low_stock' : 'in_stock';
        // Where it is, place by place.
        const held = (product.stock ?? [])
          .filter(level => level.quantity > 0 && names.has(level.location_id))
          .map(level => `${names.get(level.location_id)} ${formatQuantity(level.quantity)}`);
        return { product, quantity, meta: [product.unit, ...held].join(' · '), status };
      })
      .filter(({ product, status }) => {
        if (needle && !product.name.toLowerCase().includes(needle) && !product.sku.toLowerCase().includes(needle)) {
          return false;
        }
        if (filter === 'all') return true;
        return product.is_active && status === (filter === 'low' ? 'low_stock' : 'out_of_stock');
      })
      .sort((a, b) => a.product.name.localeCompare(b.product.name));
  }, [products.data, stock.data, alerts.data, places, location, filter, query]);

  // Stock is kept per place, so with none chosen there is nothing to read: the stock query stays disabled, and
  // without this the screen would show its skeleton for ever.
  if (places.length === 0) {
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

  const ready = products.data !== undefined && (!location || stock.data !== undefined);
  const pending = products.data === undefined ? products : stock;

  return (
    <View style={styles.screen}>
      <FlashList
        data={ready ? rows : []}
        keyExtractor={row => row.product.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={products.isRefetching || stock.isRefetching}
            onRefresh={() => {
              products.refetch();
              if (location) stock.refetch();
              else alerts.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <ChipRow
              options={FILTERS.map(value => ({ value, label: t(`stock.filters.${value}`) }))}
              value={filter}
              onChange={setFilter}
            />
            <TextField
              placeholder={t('productList.search')}
              accessibilityLabel={t('productList.searchLabel')}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              autoCapitalize="none"
            />
            <Button
              label={t('productList.add')}
              icon={Plus}
              variant="secondary"
              onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductForm, {})}
            />
            {!location && places.length > 1 ? (
              <Button
                label={t('stock.compare')}
                icon={Table2}
                variant="secondary"
                onPress={() => navigation.navigate(INVENTORY_ROUTES.StockGrid)}
              />
            ) : null}
            <Text style={styles.overline}>
              {t('stock.stockAt', { name: location?.name ?? t('shellHeader.allPlaces') })}
            </Text>
          </View>
        }
        renderItem={({ item: { product, quantity, meta, status } }) => (
          <SpokenRow
            label={[
              product.name,
              product.is_active ? statusMeta('stock', status).label : t('shared.inactive'),
              formatQuantity(quantity, product.unit),
              product.sku,
            ].join(', ')}
            title={product.name}
            meta={meta}
            leading={<GoodsPicture productId={product.id} name={product.name} />}
            trailing={
              <View style={styles.end}>
                <Text style={styles.number}>{formatQuantity(quantity)}</Text>
                {product.is_active ? (
                  <StatusBadge kind="stock" status={status} size="sm" />
                ) : (
                  <Badge label={t('shared.inactive')} size="sm" />
                )}
              </View>
            }
            onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: product.id })}
          />
        )}
        ListEmptyComponent={
          !ready ? (
            <ScreenState query={pending} errorTitle={t('stock.error')} />
          ) : query || filter !== 'all' ? (
            <EmptyState icon={Search} title={t('productList.noMatchTitle')} description={t('productList.noMatchDescription')} />
          ) : (
            <EmptyState icon={Boxes} title={t('productList.emptyTitle')} description={t('productList.emptyDescription')} />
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
    header: { gap: theme.space[3], marginBottom: theme.space[2] },
    end: { alignItems: 'flex-end' as const, gap: theme.space[1] },
    number: { ...theme.typography.figureLg, color: theme.colors.ink },
  };
}
