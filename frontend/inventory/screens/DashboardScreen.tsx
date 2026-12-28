// Inventory: the totals page (More → Totals): stock totals, in/out charts, recent activity and sync status.
import { useFocusEffect } from '@react-navigation/native';
import { Ban, Boxes, Package, RefreshCw, TriangleAlert, Wallet } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, ListGroup, ScreenState, StatusBadge, useToast } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { BarChart } from '../../common/components/dashboards/BarChart';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { type Theme, useRoleAccent, useTheme } from '../../theme';
import { formatDate, formatDay, formatMoney, formatQuantity, formatSpokenDay } from '../components/format';
import { MovementRow } from '../components/MovementRow';
import { ScopeBar } from '../components/ScopeBar';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { SpokenRow } from '../components/SpokenRow';
import { inventoryErrorMessage } from '../hooks/errors';
import { useInventoryDashboard, useRetrySync, useSyncLog } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useLookups } from '../hooks/lookups';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import type { Dashboard, Movement } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/**
 * What TalkBack says for a trend chart (A8 run). The chart's own labels are days of the month, which read as bare
 * numbers ("Highest: 18, 43"); this names the day: "Stock out, last 30 days: 61 in all. Highest: 43 on 18 October."
 */
function trendSummary(t: InventoryText, title: string, trend: Dashboard['trend'], pick: 'in' | 'out'): string | undefined {
  const peak = trend.reduce<Dashboard['trend'][number] | null>((best, point) => (!best || point[pick] > best[pick] ? point : best), null);
  if (!peak || peak[pick] <= 0) return undefined;
  const total = trend.reduce((sum, point) => sum + point[pick], 0);
  return t('dashboard.trendSummary', {
    title,
    total: formatQuantity(total),
    peak: formatQuantity(peak[pick]),
    day: formatSpokenDay(peak.date),
  });
}

/** SRDS §18: the dealer's stock at a glance — totals, the 30-day trend, recent activity, alerts and marketplace sync. */
export function DashboardScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Overview>) {
  const t = useInventoryText();
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { scopeId } = useSelectedLocation();
  const [unit, setUnit] = useState<string>();
  const result = useInventoryDashboard({ locationId: scopeId, unit });
  const { data, refetch, isRefetching } = result;
  const syncLog = useSyncLog();
  const retry = useRetrySync();
  const { productById, locationById } = useLookups();
  const toast = useToast();

  // A marketplace dispatch can change stock while the dealer is elsewhere; coming back shows it.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // The daily in/out trend from the dashboard answer.
  const trend = useMemo(() => data?.trend ?? [], [data]);
  // A month with nothing moving is shown as the chart's empty message, not thirty empty bars.
  const inData = useMemo(
    () => (trend.some(point => point.in > 0) ? trend.map(point => ({ label: formatDay(point.date), value: point.in })) : []),
    [trend],
  );
  // Units out per day, for the second chart.
  const outData = useMemo(
    () => (trend.some(point => point.out > 0) ? trend.map(point => ({ label: formatDay(point.date), value: point.out })) : []),
    [trend],
  );

  // Retries failed marketplace sync events and shows the result.
  const onRetry = async () => {
    try {
      const { applied } = await retry.mutateAsync();
      toast.success(t('shared.dispatchesApplied', { count: applied }));
    } catch (err) {
      toast.error(inventoryErrorMessage(err));
    }
  };

  // One recent movement row.
  const renderMovement = (movement: Movement) => (
    <MovementRow
      key={movement.id}
      movement={movement}
      productName={productById.get(movement.product_id)?.name}
      locationName={locationById.get(movement.location_id)?.name}
    />
  );

  if (!data) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('dashboard.error')} />
      </View>
    );
  }

  const { totals } = data;
  // The three newest sync log entries.
  const recentSync = (syncLog.data ?? []).slice(0, 3);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
    >
      <ScopeBar units={data.units} unit={data.unit} onUnit={setUnit} />
      <View style={styles.tiles}>
        <StatTile label={t('dashboard.products')} value={totals.products} icon={Package} />
        {/* One tile per unit: bags and sprayers are never added together (D30). */}
        {totals.stock_by_unit.map(total => (
          <StatTile
            key={total.unit}
            label={t('dashboard.stockUnits', { unit: total.unit })}
            value={formatQuantity(total.quantity)}
            icon={Boxes}
          />
        ))}
        <StatTile
          label={t('dashboard.lowStock')}
          value={totals.low_stock}
          icon={TriangleAlert}
          accent={theme.colors.status.warning.mark}
        />
        <StatTile label={t('dashboard.outOfStock')} value={totals.out_of_stock} icon={Ban} accent={theme.colors.status.danger.mark} />
        <StatTile label={t('dashboard.valueAtCost')} value={formatMoney(Math.round(totals.inventory_value))} icon={Wallet} />
      </View>

      <Section title={t('dashboard.last30')}>
        <Card>
          <Text style={styles.overline}>{[t('operations.in'), data.unit].filter(Boolean).join(' · ')}</Text>
          <BarChart
            data={inData}
            color={theme.colors.status.success.mark}
            emptyMessage={t('dashboard.noStockIn')}
            accessibilityLabel={trendSummary(t, t('operations.in'), trend, 'in')}
          />
          <Text style={styles.overline}>{[t('operations.out'), data.unit].filter(Boolean).join(' · ')}</Text>
          <BarChart
            data={outData}
            color={accent.mark}
            emptyMessage={t('dashboard.noStockOut')}
            accessibilityLabel={trendSummary(t, t('operations.out'), trend, 'out')}
          />
        </Card>
      </Section>

      <Section
        title={t('dashboard.alerts')}
        actionLabel={data.alerts.length > 0 ? t('dashboard.seeAll') : undefined}
        onAction={() => navigation.navigate(INVENTORY_ROUTES.Alerts)}
      >
        {data.alerts.length === 0 ? (
          <Text style={styles.caption}>{t('dashboard.allAbove')}</Text>
        ) : (
          <ListGroup>
            {data.alerts.slice(0, 5).map(alert => (
              <SpokenRow
                key={`${alert.product_id}-${alert.location_id ?? 'all'}`}
                label={t('dashboard.alertSpoken', {
                  name: [alert.name, alert.location_name].filter(Boolean).join(', '),
                  status: statusMeta('stock', alert.status).label,
                  quantity: formatQuantity(alert.quantity, alert.unit),
                  threshold: formatQuantity(alert.reorder_threshold),
                })}
                title={alert.name}
                meta={[
                  alert.location_name,
                  t('dashboard.alertMeta', {
                    quantity: formatQuantity(alert.quantity, alert.unit),
                    threshold: formatQuantity(alert.reorder_threshold),
                  }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={<StatusBadge kind="stock" status={alert.status} size="sm" />}
                onPress={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: alert.product_id })}
              />
            ))}
          </ListGroup>
        )}
      </Section>

      {data.alerts.length > 0 ? (
        <View style={styles.restock}>
          {data.alerts.slice(0, 3).map(alert => (
            <Button
              key={`${alert.product_id}-${alert.location_id ?? 'all'}`}
              label={t('dashboard.restock', { name: alert.name })}
              variant="secondary"
              onPress={() => navigation.navigate(INVENTORY_ROUTES.Operation, { operation: 'in', productId: alert.product_id })}
            />
          ))}
        </View>
      ) : null}

      <Section
        title={t('dashboard.recentMovements')}
        onAction={() => navigation.navigate(INVENTORY_ROUTES.Movements)}
        actionLabel={t('dashboard.history')}
      >
        {data.recent_movements.length === 0 ? (
          <Text style={styles.caption}>{t('dashboard.noMovements')}</Text>
        ) : (
          <ListGroup>{data.recent_movements.map(renderMovement)}</ListGroup>
        )}
      </Section>

      <Section title={t('dashboard.recentAdjustments')}>
        {data.recent_adjustments.length === 0 ? (
          <Text style={styles.caption}>{t('dashboard.noAdjustments')}</Text>
        ) : (
          <ListGroup>{data.recent_adjustments.map(renderMovement)}</ListGroup>
        )}
      </Section>

      <Section title={t('dashboard.recentRestocks')}>
        {data.recent_restocks.length === 0 ? (
          <Text style={styles.caption}>{t('dashboard.noRestocks')}</Text>
        ) : (
          <ListGroup>{data.recent_restocks.map(renderMovement)}</ListGroup>
        )}
      </Section>

      <Section
        title={t('dashboard.recentPurchases')}
        actionLabel={t('dashboard.allPurchases')}
        onAction={() => navigation.navigate(INVENTORY_ROUTES.Purchases)}
      >
        {data.recent_purchases.length === 0 ? (
          <Text style={styles.caption}>{t('dashboard.noPurchases')}</Text>
        ) : (
          <ListGroup>
            {data.recent_purchases.map(purchase => (
              <SpokenRow
                key={purchase.id}
                label={t('dashboard.purchaseSpoken', {
                  title: purchase.reference || t('shared.purchase'),
                  status: statusMeta('purchase', purchase.status).label,
                  date: formatDate(purchase.purchased_on),
                })}
                title={purchase.reference || t('shared.purchase')}
                meta={formatDate(purchase.purchased_on)}
                trailing={<StatusBadge kind="purchase" status={purchase.status} size="sm" />}
                onPress={() => navigation.navigate(INVENTORY_ROUTES.PurchaseDetail, { purchaseId: purchase.id })}
              />
            ))}
          </ListGroup>
        )}
      </Section>

      <Section
        title={t('dashboard.marketplaceSync')}
        actionLabel={t('dashboard.syncLog')}
        onAction={() => navigation.navigate(INVENTORY_ROUTES.SyncLog)}
      >
        <Card style={styles.actions}>
          <Text style={styles.body}>
            {data.sync_failures === 0
              ? t('dashboard.syncAllGood')
              : t('dashboard.syncFailed', { count: data.sync_failures })}
          </Text>
          {recentSync.map(entry => (
            <View key={entry.id} style={styles.row}>
              <StatusBadge kind="sync" status={entry.status} size="sm" />
              <Text style={styles.caption}>{formatDate(entry.processed_at)}</Text>
            </View>
          ))}
          {data.sync_failures > 0 ? (
            <Button label={t('dashboard.retryFailed')} icon={RefreshCw} variant="secondary" loading={retry.isPending} onPress={onRetry} />
          ) : null}
        </Card>
      </Section>
    </ScrollView>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return { ...makeScreenStyles(theme), ...StyleSheet.create({ restock: { gap: theme.space[2] } }) };
}
