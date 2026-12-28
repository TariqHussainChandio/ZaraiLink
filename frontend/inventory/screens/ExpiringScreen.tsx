// Inventory: lots near their expiry date and expired ones, with removing what has expired (D30 W5).
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Banner, ChipRow, EmptyState, ListGroup, ScreenState, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatDate, formatQuantity } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { useLots, useRemoveExpired } from '../hooks/buying';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useInventoryText } from '../i18n/translations';
import type { Lot } from '../types/inventory';

const FILTERS = ['30', '90', 'expired'] as const;

export function ExpiringScreen() {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('30');
  // The 90-day read holds the other two lists as well.
  const result = useLots(90);
  const remove = useRemoveExpired();
  const toast = useToast();
  const [removing, setRemoving] = useState<Lot | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A sale or a dispatch elsewhere changes what is left, and a day passing changes what has expired.
  const { refetch } = result;
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  if (!result.data) {
    return <ScreenState query={result} errorTitle={t('lots.error')} />;
  }
  const lots = result.data.filter(lot =>
    filter === 'expired' ? lot.days_left < 0 : lot.days_left >= 0 && lot.days_left <= Number(filter),
  );
  const left = (lot: Lot) => {
    if (lot.days_left < 0) return t('lots.ago', { count: -lot.days_left });
    return lot.days_left === 0 ? t('lots.today') : t('lots.daysLeft', { count: lot.days_left });
  };

  // Writes the chosen lot off.
  const onRemove = async () => {
    if (!removing) return;
    setError(null);
    try {
      await remove.mutateAsync({ batchId: removing.batch_id, locationId: removing.location_id });
      hapticSuccess();
      toast.success(t('lots.removed'));
    } catch (err) {
      setError(writeErrorMessage(err));
      result.refetch();
    }
    setRemoving(null);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={result.isRefetching} onRefresh={() => result.refetch()} />}
    >
      <ChipRow
        options={FILTERS.map(value => ({ value, label: t(`lots.filters.${value}`) }))}
        value={filter}
        onChange={setFilter}
      />
      {error ? (
        <Banner tone="danger" title={writeErrorTitle(error)}>
          {error}
        </Banner>
      ) : null}
      {lots.length === 0 ? (
        <EmptyState title={t('lots.noneTitle')} description={t('lots.noneBody')} />
      ) : (
        <ListGroup>
          {lots.map(lot => {
            const meta = [
              lot.lot_number ? t('lots.lot', { lot: lot.lot_number }) : null,
              lot.location_name,
              t('lots.expires', { date: formatDate(lot.expiry_date) }),
              left(lot),
            ].filter(Boolean);
            const quantity = formatQuantity(lot.quantity, lot.unit);
            return (
              <SpokenRow
                key={`${lot.batch_id}-${lot.location_id}`}
                label={[lot.product_name, quantity, ...meta, lot.days_left < 0 ? t('lots.remove') : null]
                  .filter(Boolean)
                  .join(', ')}
                title={lot.product_name}
                meta={meta.join(' · ')}
                trailing={<Text style={styles.figure}>{quantity}</Text>}
                onPress={lot.days_left < 0 ? () => setRemoving(lot) : undefined}
              />
            );
          })}
        </ListGroup>
      )}
      <View>
        <Text style={styles.caption}>{t('lots.note')}</Text>
      </View>
      <ConfirmSheet
        visible={removing !== null}
        title={t('lots.removeTitle')}
        message={
          removing
            ? t('lots.removeBody', {
                quantity: formatQuantity(removing.quantity, removing.unit),
                name: removing.product_name,
                place: removing.location_name,
              })
            : ''
        }
        confirmLabel={t('lots.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={onRemove}
        onClose={() => setRemoving(null)}
      />
    </ScrollView>
  );
}
