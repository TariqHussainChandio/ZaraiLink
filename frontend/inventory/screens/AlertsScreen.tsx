// Inventory: alert centre listing low and out-of-stock products.
import { FlashList } from '@shopify/flash-list';
import { CircleCheck, Settings } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { RefreshControl, View } from 'react-native';
import { Button, EmptyState, ScreenState } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { AlertRow } from '../components/AlertRow';
import { ScopeBar } from '../components/ScopeBar';
import { makeScreenStyles } from '../components/screenStyles';
import { useStockAlerts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** The alert centre (SRDS §24): every product that is out of stock or at or under its reorder level. */
export function AlertsScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Alerts>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { scopeId } = useSelectedLocation();
  const result = useStockAlerts(true, scopeId);
  const { data, refetch, isRefetching } = result;

  // Out of stock first: it is the one that loses a sale today.
  const alerts = useMemo(
    () => [...(data ?? [])].sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'out_of_stock' ? -1 : 1)),
    [data],
  );

  if (!data) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('alerts.error')} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlashList
        data={alerts}
        keyExtractor={alert => `${alert.product_id}-${alert.location_id ?? 'all'}`}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScopeBar />
            <Button
              label={t('alerts.settings')}
              icon={Settings}
              variant="quiet"
              size="sm"
              onPress={() => navigation.navigate(INVENTORY_ROUTES.AlertSettings)}
            />
          </View>
        }
        renderItem={({ item: alert }) => (
          <AlertRow
            detailed
            alert={alert}
            onOpen={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: alert.product_id })}
            onMove={(fromLocationId, toLocationId) =>
              navigation.navigate(INVENTORY_ROUTES.Send, {
                productId: alert.product_id,
                fromLocationId,
                toLocationId,
              })
            }
          />
        )}
        ListEmptyComponent={
          <EmptyState icon={CircleCheck} title={t('alerts.emptyTitle')} description={t('alerts.emptyDescription')} />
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
    header: { gap: theme.space[2], marginBottom: theme.space[2] },
  };
}
