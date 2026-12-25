// Dealer: analytics screen with monthly units sold from stock and the best sellers.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenState, SkeletonList } from '../../common/components';
import { ActivityFeed } from '../../common/components/dashboards/ActivityFeed';
import { BarChart } from '../../common/components/dashboards/BarChart';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { useDealerAnalytics } from '../../common/analytics';
import { useAuthStore } from '../../state/authStore';
import { useTheme, type Theme } from '../../theme';
import { formatMonth } from '../../utils/dates';
import { formatRs } from '../../utils/money';
import { useDealerText } from '../i18n/translations';

// Number format used on this screen: Western digits in English and in Urdu (D21).
const UNITS = new Intl.NumberFormat('en-PK');

// Shows the dealer's sales analytics, refreshed each time the screen opens.
export function DealerAnalyticsScreen() {
  const t = useDealerText();
  const chartTitle = t('analytics.chartTitle');
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const userId = useAuthStore(state => state.user?.id);
  const analytics = useDealerAnalytics(!!userId);
  const { refetch } = analytics;

  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  return (
    <ScreenState
      // A disabled query (no signed-in user) stays pending forever; it is not loading, so it must not show a skeleton.
      query={{ ...analytics, isPending: analytics.isPending && !!userId }}
      errorTitle={t('analytics.error')}
      skeleton={<SkeletonList count={3} />}
      isEmpty={() => false}
    >
      {data => (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
          <View style={styles.statsRow}>
            <StatTile label={t('analytics.totalSales')} value={formatRs(data.totalSales)} accent={theme.colors.module.payments} />
            <StatTile label={t('analytics.totalOrders')} value={data.totalOrders} accent={theme.colors.module.orders} />
            {/* Low stock is a warning, not the dealer's colour: the dealer orange would read as branding (AD-12). */}
            <StatTile label={t('analytics.lowStock')} value={data.lowStockCount} tone={data.lowStockCount > 0 ? 'warning' : undefined} />
          </View>

          <Text style={styles.sectionTitle}>{chartTitle}</Text>
          {/* The API adds every sold item in the unit it was sold in (bags, kilograms, litres), so the bars are a count
              of sold units, not of one measure. Per-unit series need the analytics endpoint to group by unit (AD-19). */}
          <Text style={styles.chartNote}>{t('analytics.chartNote')}</Text>
          <BarChart
            data={data.inventoryMovement.map(m => ({ label: formatMonth(m.month), value: m.value }))}
            accessibilityLabel={
              data.inventoryMovement.length === 0
                ? t('analytics.chartEmpty', { title: chartTitle })
                : t('analytics.chartSummary', {
                    title: chartTitle,
                    points: data.inventoryMovement.map(m => `${formatMonth(m.month)} ${UNITS.format(m.value)}`).join(', '),
                  })
            }
            emptyMessage={t('analytics.noMovement')}
          />

          <ActivityFeed
            title={t('analytics.bestSellers')}
            emptyMessage={t('analytics.noSales')}
            items={data.bestSellers.map(p => ({
              id: p.listingId,
              title: p.title,
              subtitle: t('analytics.revenue', { amount: formatRs(p.revenue) }),
              value: t('analytics.sold', { units: UNITS.format(p.unitsSold) }),
            }))}
          />
        </ScrollView>
      )}
    </ScreenState>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    chartNote: { ...typography.caption, color: colors.ink2, marginBottom: space[2] },
    container: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    content: {
      padding: space[4],
    },
    statsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space[3],
      marginBottom: space[6],
    },
    sectionTitle: {
      ...typography.bodyStrong,
      color: colors.ink,
      marginBottom: space[2],
    },
  });
}
