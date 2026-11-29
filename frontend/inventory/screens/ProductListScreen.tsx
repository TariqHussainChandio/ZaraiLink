// Inventory: searchable list of the dealer's products.
import { FlashList } from '@shopify/flash-list';
import { Package, Plus, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Badge, Button, EmptyState, ScreenState, StatusBadge, TextField } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { type Theme, useTheme } from '../../theme';
import { formatQuantity, productStatus } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { useProducts } from '../hooks/inventory';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** Every product the dealer stocks, searchable by name or SKU, with its total stock and status. */
export function ProductListScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Products>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const result = useProducts();
  const { data, refetch, isRefetching } = result;
  const [query, setQuery] = useState('');

  // Products whose name or SKU matches the search text.
  const products = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const all = data ?? [];
    if (!needle) return all;
    return all.filter(
      product => product.name.toLowerCase().includes(needle) || product.sku.toLowerCase().includes(needle),
    );
  }, [data, query]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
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
          onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductForm, {})}
        />
      </View>
      {/* The search box stays above the list in every state; the list's own empty states cover "none yet" and
          "no match". */}
      <ScreenState query={result} errorTitle={t('productList.error')}>
        {() => (
          <FlashList
            data={products}
            keyExtractor={product => product.id}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
            renderItem={({ item: product }) => (
              <SpokenRow
                // The status is part of the button's name (A8), as the badge shows it.
                label={[
                  product.name,
                  product.is_active ? statusMeta('stock', productStatus(product)).label : t('shared.inactive'),
                  t('productList.atDefault', { quantity: formatQuantity(product.default_location_quantity, product.unit) }),
                  t('productList.inTotal', { quantity: formatQuantity(product.total_quantity) }),
                  product.sku,
                ].join(', ')}
                title={product.name}
                // The badge is the default location's (what alerts and the marketplace go by); the total sits beside it.
                meta={t('productList.meta', {
                  sku: product.sku,
                  atDefault: formatQuantity(product.default_location_quantity, product.unit),
                  total: formatQuantity(product.total_quantity),
                })}
                trailing={
                  product.is_active ? (
                    <StatusBadge kind="stock" status={productStatus(product)} size="sm" />
                  ) : (
                    <Badge label={t('shared.inactive')} size="sm" />
                  )
                }
                onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: product.id })}
              />
            )}
            ListEmptyComponent={
              query ? (
                <EmptyState icon={Search} title={t('productList.noMatchTitle')} description={t('productList.noMatchDescription')} />
              ) : (
                <EmptyState
                  icon={Package}
                  title={t('productList.emptyTitle')}
                  description={t('productList.emptyDescription')}
                />
              )
            }
          />
        )}
      </ScreenState>
    </View>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  const base = makeScreenStyles(theme);
  return {
    ...base,
    header: { padding: theme.space[4], gap: theme.space[3] },
    list: { paddingHorizontal: theme.space[4], paddingBottom: theme.space[12] },
  };
}
