// Inventory: filterable list of stock movements (the activity history).
import { FlashList } from '@shopify/flash-list';
import { History, SlidersHorizontal } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { Button, Chip, ChipRow, EmptyState, ScreenState, SelectField, useToast } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { formatQuantity } from './format';
import { type Theme, useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { inventoryErrorMessage } from '../hooks/errors';
import { useMovements, useUndoMovement } from '../hooks/inventory';
import { usePakistanDay } from '../hooks/pakistanDay';
import { useSelectedLocation } from '../hooks/location';
import { useLookups } from '../hooks/lookups';
import { MOVEMENT_SOURCES, type Movement, type MovementFilters, type MovementSource } from '../types/inventory';
import { useInventoryText } from '../i18n/translations';
import { ConfirmSheet } from './ConfirmSheet';
import { MovementRow } from './MovementRow';
import { canUndo, ledgerKey, reversedIds } from './undo';
import { makeScreenStyles } from './screenStyles';

// The period filter choices, and the 'all products' filter value.
type Period = '7' | '30' | '90' | 'all';

const PERIODS: readonly Period[] = ['7', '30', '90', 'all'];

const ALL_PRODUCTS = 'all';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day `days` ago as "YYYY-MM-DD": the API's `from` is an inclusive date, not a timestamp (a timestamp was
 * refused with a 422 on the emulator). It stays the same all day, and so does the filter's cache key. */
function since(period: Period, today: string): string | undefined {
  if (period === 'all') return undefined;
  return new Date(Date.parse(`${today}T00:00:00Z`) - Number(period) * DAY_MS).toISOString().slice(0, 10);
}

export interface MovementHistoryProps {
  /** Opens filtered to one product (from a product's "All" link). */
  initialProductId?: string;
  /** Fixes the history to one place (opened from that place's page), whatever the app bar has chosen. */
  locationId?: string;
  /** Rendered above the filters, inside the list's scroll. */
  header?: React.ReactElement;
}

/** The ledger (SRDS §22, §25), newest first; its filters (source, product, period) wait behind one button (D30). The
 * server filters; nothing is computed from a partial list on the phone. */
export function MovementHistory({ initialProductId, locationId, header }: MovementHistoryProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [sources, setSources] = useState<MovementSource[]>([]);
  const [productId, setProductId] = useState<string>(initialProductId ?? ALL_PRODUCTS);
  const [period, setPeriod] = useState<Period>('30');
  const { products, productById, locationById } = useLookups();
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The entry the dealer asked to undo, while the sheet asks them to confirm.
  const [undoing, setUndoing] = useState<Movement | null>(null);
  const undo = useUndoMovement();
  const toast = useToast();

  // The Pakistan day the period counts back from; it moves at midnight, so the filter does too.
  const today = usePakistanDay();
  const { scopeId } = useSelectedLocation();
  const filters = useMemo<MovementFilters>(
    () => ({
      sources: sources.length > 0 ? [...sources].sort() : undefined,
      productId: productId === ALL_PRODUCTS ? undefined : productId,
      locationId: locationId ?? scopeId,
      from: since(period, today),
    }),
    [sources, productId, period, today, locationId, scopeId],
  );
  const result = useMovements(filters);
  const { data, refetch, isRefetching } = result;

  const reversed = useMemo(() => reversedIds(data ?? []), [data]);

  const confirmUndo = async () => {
    if (!undoing) return;
    try {
      await undo.mutateAsync(undoing.id);
      hapticSuccess();
      toast.success(t('saved.undoneTitle'));
    } catch (err) {
      toast.error(inventoryErrorMessage(err));
    }
    setUndoing(null);
  };

  // Product filter choices, starting with all products.
  const productOptions = useMemo(
    () => [
      { id: ALL_PRODUCTS, label: t('movementHistory.allProducts') },
      ...products.map(item => ({ id: item.id, label: item.name })),
    ],
    [products, t],
  );

  // The period chips, in the language shown.
  const periodOptions = useMemo(() => PERIODS.map(value => ({ value, label: t(`movementHistory.periods.${value}`) })), [t]);

  // Turns one source filter on or off.
  const toggle = (source: MovementSource) =>
    setSources(current => (current.includes(source) ? current.filter(item => item !== source) : [...current, source]));

  return (
    <>
    <FlashList
      data={data ?? []}
      keyExtractor={movement => movement.id}
      contentContainerStyle={styles.list}
      // The filters open a picker sheet with a search field: without this the first tap after typing only closes the
      // keyboard (the B3 picker fix, applied to this list's scroll view).
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
      ListHeaderComponent={
        <View style={styles.filters}>
          {header}
          <Button
            label={t(filtersOpen ? 'movementHistory.hideFilters' : 'movementHistory.filters')}
            icon={SlidersHorizontal}
            variant="secondary"
            onPress={() => setFiltersOpen(open => !open)}
          />
          {filtersOpen ? (
            <>
          <SelectField label={t('movementHistory.product')} value={productId} options={productOptions} onSelect={setProductId} />
          <Text style={styles.overline}>{t('movementHistory.period')}</Text>
          <ChipRow options={periodOptions} value={period} onChange={setPeriod} />
          <Text style={styles.overline}>{t('movementHistory.source')}</Text>
          {/* Wraps: in one scrolling row the later sources sat off screen, where nobody looked for them. */}
          <View style={styles.sources}>
            {MOVEMENT_SOURCES.map(source => (
              <Chip
                key={source}
                label={statusMeta('movement', source).label}
                selected={sources.includes(source)}
                onPress={() => toggle(source)}
              />
            ))}
          </View>
            </>
          ) : null}
        </View>
      }
      renderItem={({ item: movement }) => (
        <MovementRow
          movement={movement}
          productName={productById.get(movement.product_id)?.name}
          locationName={locationById.get(movement.location_id)?.name}
          onUndo={canUndo(movement, reversed) ? () => setUndoing(movement) : undefined}
        />
      )}
      ListEmptyComponent={
        data ? (
          <EmptyState icon={History} title={t('movementHistory.emptyTitle')} description={t('movementHistory.emptyDescription')} />
        ) : (
          <ScreenState query={result} errorTitle={t('movementHistory.error')} />
        )
      }
    />
    <ConfirmSheet
      visible={undoing !== null}
      title={t('undo.title')}
      message={
        undoing
          ? t('undo.message', {
              entry: t(`ledger.${ledgerKey(undoing)}`, {
                name: productById.get(undoing.product_id)?.name ?? t('shared.product'),
              }),
              quantity: formatQuantity(undoing.quantity, productById.get(undoing.product_id)?.unit),
            })
          : ''
      }
      confirmLabel={t('undo.confirm')}
      loading={undo.isPending}
      onConfirm={confirmUndo}
      onClose={() => setUndoing(null)}
    />
    </>
  );
}

// Builds this component's styles from the theme.
function makeStyles(theme: Theme) {
  return {
    ...makeScreenStyles(theme),
    list: { padding: theme.space[4], paddingBottom: theme.space[12] },
    filters: { gap: theme.space[3], marginBottom: theme.space[3] },
    sources: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: theme.space[2] },
  };
}
