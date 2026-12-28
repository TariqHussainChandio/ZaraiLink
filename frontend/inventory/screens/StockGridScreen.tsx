// Inventory: every product against every place, to see at a glance where goods are and where they are short (D30 W3).
import { TriangleAlert } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ChipRow, EmptyState, ScreenState, Sheet } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { formatQuantity, levelAt, minimumAt, minimumRule, stockStatus } from '../components/format';
import { MinimumSheet, type MinimumSheetProps } from '../components/MinimumSheet';
import { makeScreenStyles } from '../components/screenStyles';
import { useProducts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import type { InventoryLocation, ProductView } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

type Filter = 'all' | 'low' | 'out';
const FILTERS: readonly Filter[] = ['all', 'low', 'out'];
type Cell = { product: ProductView; place: InventoryLocation };

// What one cell says: nothing is expected where the goods are not kept, so that is not "out".
function cellState(product: ProductView, place: InventoryLocation) {
  const quantity = levelAt(product, place.id);
  const kept =
    place.is_default ||
    minimumRule(product, place.id) !== null ||
    (product.stock ?? []).some(level => level.location_id === place.id);
  const status = kept ? stockStatus(quantity, minimumAt(product, place.id)) : 'in_stock';
  return { quantity, status };
}

export function StockGridScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.StockGrid>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations: places } = useSelectedLocation();
  const products = useProducts();
  const [filter, setFilter] = useState<Filter>('all');
  const [chosen, setChosen] = useState<Cell | null>(null);
  const [setting, setSetting] = useState<MinimumSheetProps['target']>(null);
  // More than two places no longer fit side by side; the table then scrolls sideways.
  const wide = places.length > 2;

  if (!products.data) {
    return (
      <View style={styles.screen}>
        <ScreenState query={products} errorTitle={t('stock.error')} />
      </View>
    );
  }

  const rows = products.data
    .filter(product => product.is_active)
    .filter(
      product =>
        filter === 'all' ||
        places.some(place => cellState(product, place).status === (filter === 'low' ? 'low_stock' : 'out_of_stock')),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const column = wide ? styles.fixed : styles.flex;

  // Starts an entry for the chosen cell and closes the choices.
  const operate = (operation: 'transfer' | 'adjust') => {
    if (!chosen) return;
    const { product, place } = chosen;
    setChosen(null);
    if (operation === 'transfer') {
      navigation.navigate(INVENTORY_ROUTES.Send, { productId: product.id, fromLocationId: place.id });
    } else {
      navigation.navigate(INVENTORY_ROUTES.Operation, { operation, productId: product.id, fromLocationId: place.id });
    }
  };

  const table = (
    <View style={wide ? undefined : styles.flex}>
      <View style={styles.tableRow}>
        <Text style={[styles.head, styles.name]}>{t('grid.product')}</Text>
        {places.map(place => (
          <Text key={place.id} style={[styles.head, styles.number, column]}>
            {place.name}
          </Text>
        ))}
        <Text style={[styles.head, styles.number, column]}>{t('grid.total')}</Text>
      </View>
      {rows.map(product => (
        <View key={product.id} style={styles.tableRow}>
          <View style={styles.name}>
            <Text style={styles.body}>{product.name}</Text>
            <Text style={styles.caption}>{product.unit}</Text>
          </View>
          {places.map(place => {
            const { quantity, status } = cellState(product, place);
            return (
              <Pressable
                key={place.id}
                style={[styles.cell, column, status === 'in_stock' ? null : styles.short]}
                android_ripple={{ color: theme.colors.ripple }}
                accessibilityRole="button"
                accessibilityLabel={[
                  product.name,
                  place.name,
                  formatQuantity(quantity, product.unit),
                  status === 'in_stock' ? null : t(status === 'low_stock' ? 'grid.low' : 'grid.out'),
                ]
                  .filter(Boolean)
                  .join(', ')}
                onPress={() => setChosen({ product, place })}
              >
                {status === 'in_stock' ? null : (
                  <TriangleAlert color={theme.colors.status.warning.ink} size={theme.size.iconSm} />
                )}
                <Text style={styles.figure}>{formatQuantity(quantity)}</Text>
              </Pressable>
            );
          })}
          <Text
            style={[styles.figure, styles.number, column]}
            accessibilityLabel={`${product.name}, ${t('grid.total')}, ${formatQuantity(product.total_quantity, product.unit)}`}
          >
            {formatQuantity(product.total_quantity)}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <ScrollView
      style={styles.screen}
      // Also governs the sheets opened from here: without it the first tap on a sheet's button only closes the keyboard.
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={products.isRefetching} onRefresh={() => products.refetch()} />}
    >
      <ChipRow
        options={FILTERS.map(value => ({ value, label: t(`stock.filters.${value}`) }))}
        value={filter}
        onChange={setFilter}
      />
      {rows.length === 0 ? (
        <EmptyState title={t('productList.noMatchTitle')} description={t('productList.noMatchDescription')} />
      ) : wide ? (
        <ScrollView horizontal>{table}</ScrollView>
      ) : (
        table
      )}
      <Text style={styles.caption}>{t('grid.help')}</Text>

      <Sheet visible={chosen !== null} onClose={() => setChosen(null)} title={chosen ? `${chosen.product.name} · ${chosen.place.name}` : undefined}>
        <Button
          label={t('grid.move')}
          disabled={!chosen || levelAt(chosen.product, chosen.place.id) <= 0}
          onPress={() => operate('transfer')}
        />
        <Button label={t('grid.count')} variant="secondary" onPress={() => operate('adjust')} />
        <Button
          label={t('grid.minimum')}
          variant="secondary"
          onPress={() => {
            if (!chosen) return;
            setSetting({ product: chosen.product, locationId: chosen.place.id, placeName: chosen.place.name });
            setChosen(null);
          }}
        />
      </Sheet>
      <MinimumSheet target={setting} onClose={() => setSetting(null)} />
    </ScrollView>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  const own = StyleSheet.create({
    tableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.space[1],
      paddingVertical: theme.space[1],
      borderBottomWidth: theme.borders.hairline,
      borderBottomColor: theme.colors.line,
    },
    head: { ...theme.typography.label, color: theme.colors.ink2 },
    name: { width: theme.space[12] * 2 },
    flex: { flex: 1 },
    fixed: { width: theme.space[12] + theme.space[8] },
    number: { textAlign: 'right' },
    cell: {
      minHeight: theme.size.touchMin,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: theme.space[1],
      paddingHorizontal: theme.space[1],
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surface,
    },
    short: { backgroundColor: theme.colors.status.warning.soft },
  });
  return { ...makeScreenStyles(theme), ...own };
}
