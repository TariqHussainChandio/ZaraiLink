// Farmer analytics screen: sales totals and products ranked by revenue.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ListGroup, ListRow, QueryState, ScreenScaffold } from '../../common/components';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { useFarmerAnalytics } from '../../common/analytics';
import { useAuthStore } from '../../state/authStore';
import { useTheme, type Theme } from '../../theme';
import { formatRs } from '../../utils/money';
import { useFarmerText } from '../i18n/translations';

/** The farmer's sales picture (FA-24): the totals as tiles, then the products ranked by what they earned. One list, not a
 * chart and a list saying the same thing. The API sends totals and a product ranking, not a month-by-month series, so
 * there is no month axis to name. */
export function FarmerAnalyticsScreen() {
  const theme = useTheme();
  const t = useFarmerText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const userId = useAuthStore(state => state.user?.id);
  const query = useFarmerAnalytics(!!userId);
  const { data: analytics, refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  const reload = () => {
    refetch();
  };

  // Highest earner first; the API ranks by units sold, which is not what "top" means to someone selling produce.
  const ranked = useMemo(() => [...(analytics?.popularProducts ?? [])].sort((a, b) => b.revenue - a.revenue), [analytics]);

  return (
    <ScreenScaffold onRefresh={reload} refreshing={query.isRefetching && !query.isPending}>
      <QueryState query={query} failureTitle={t('analytics.loadFailed')}>
        {analytics ? (
          <>
            {/* Said in words first: the figures below are tiles, and the ranking is a list, so this is the one-line summary. */}
            <Text style={styles.summary} accessibilityRole="header">
              {t('analytics.summary', { amount: formatRs(analytics.totalSales) })}
            </Text>

            <View style={styles.tiles}>
              <StatTile label={t('analytics.sales')} value={formatRs(analytics.totalSales)} note={t('analytics.salesNote')} />
              <StatTile label={t('analytics.orders')} value={analytics.totalOrders} note={t('analytics.ordersNote')} />
              <StatTile label={t('analytics.views')} value={analytics.totalListingViews} />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('analytics.topTitle')}</Text>
              {ranked.length === 0 ? (
                <Text style={styles.empty}>{t('analytics.empty')}</Text>
              ) : (
                <ListGroup>
                  {ranked.map((product, index) => (
                    <ListRow
                      key={product.listingId}
                      title={t('analytics.rank', { rank: index + 1, title: product.title })}
                      meta={t('analytics.unitsSold', { count: product.unitsSold })}
                      trailing={<Text style={styles.revenue}>{formatRs(product.revenue)}</Text>}
                    />
                  ))}
                </ListGroup>
              )}
            </View>
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    summary: { ...typography.titleLg, color: colors.ink },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    section: { gap: space[2] },
    sectionTitle: { ...typography.title, color: colors.ink },
    empty: { ...typography.body, color: colors.ink2 },
    revenue: { ...typography.price, color: colors.ink },
  });
}
