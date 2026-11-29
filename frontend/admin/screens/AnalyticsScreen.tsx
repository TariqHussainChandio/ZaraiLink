// Admin: platform analytics shown as monthly bar charts.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { QueryState, ScreenScaffold } from '../../common/components';
import { BarChart } from '../../common/components/dashboards/BarChart';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { statusMeta } from '../../common/constants/status';
import { useAdminAnalytics } from '../hooks/admin';
import { useTheme, type Theme } from '../../theme';
import { formatMonth } from '../../utils/dates';
import { formatRs } from '../../utils/money';
import { useAdminText } from '../i18n/translations';

const percent = new Intl.NumberFormat('en-PK', { style: 'percent', maximumFractionDigits: 0 });
const figure = new Intl.NumberFormat('en-PK');

interface Month {
  month: string;
  value: number;
}

/** A chart's bars from the API's "2026-05" months: "May", with the spoken summary "New users each month: May 12, Jun 18". */
function monthly(title: string, months: Month[]) {
  const data = months.map(m => ({ label: formatMonth(m.month), value: m.value }));
  return { data, summary: `${title}: ${data.map(d => `${d.label} ${d.value}`).join(', ')}` };
}

// Shows the analytics charts, refreshed when the screen gains focus.
export function AdminAnalyticsScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const query = useAdminAnalytics();
  const { data: analytics, refetch } = query;

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const growth = analytics ? monthly(t('analytics.newUsers'), analytics.userGrowth) : null;
  const volume = analytics ? monthly(t('analytics.ordersMonthly'), analytics.orderVolume) : null;

  return (
    <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching}>
      <QueryState query={query} failureTitle={t('analytics.failed')}>
        {analytics && growth && volume ? (
          <>
            <View style={styles.tiles}>
              <StatTile label={t('analytics.users')} value={Object.values(analytics.usersByRole).reduce((a, b) => a + b, 0)} />
              <StatTile label={t('analytics.listings')} value={analytics.totalListings} accent={theme.colors.module.marketplace} />
              <StatTile label={t('analytics.listedNow')} value={analytics.activeListings} accent={theme.colors.module.marketplace} />
            </View>

            <View>
              <Text style={styles.heading} accessibilityRole="header">
                {t('analytics.newUsers')}
              </Text>
              {/* The API has no period parameter: each chart shows the months with activity, up to the latest six
                  (_group_by_month), so the screen says that instead of offering a period selector it cannot honour. */}
              <Text style={styles.caption}>{t('analytics.newUsersCaption')}</Text>
              <BarChart data={growth.data} accessibilityLabel={growth.summary} emptyMessage={t('analytics.noSignups')} />
            </View>

            <View style={styles.tiles}>
              <StatTile label={t('analytics.orders')} value={analytics.totalOrders} accent={theme.colors.module.orders} />
              <StatTile label={t('analytics.payments')} value={formatRs(analytics.paymentsTotal)} accent={theme.colors.module.payments} />
              {/* Experts only: dealers waiting are counted in Approvals. */}
              <StatTile label={t('analytics.expertsWaiting')} value={analytics.pendingExpertVerifications} accent={theme.colors.module.expert} />
            </View>

            <View>
              <Text style={styles.heading} accessibilityRole="header">
                {t('analytics.ordersMonthly')}
              </Text>
              <Text style={styles.caption}>{t('analytics.ordersCaption')}</Text>
              <BarChart data={volume.data} accessibilityLabel={volume.summary} emptyMessage={t('analytics.noOrders')} />
            </View>

            <View>
              <Text style={styles.heading} accessibilityRole="header">
                {t('analytics.paymentsByStatus')}
              </Text>
              <View style={styles.tiles}>
                {Object.entries(analytics.paymentsByStatus).map(([status, count]) => (
                  <StatTile key={status} label={statusMeta('payment', status).label} value={count} accent={theme.colors.module.payments} />
                ))}
              </View>
            </View>

            <View>
              <Text style={styles.heading} accessibilityRole="header">
                {t('analytics.reportsByStatus')}
              </Text>
              <View style={styles.tiles}>
                {Object.entries(analytics.reportsByStatus).map(([status, count]) => (
                  <StatTile key={status} label={statusMeta('report', status).label} value={count} />
                ))}
              </View>
            </View>

            <Text style={styles.footnote}>
              {t('analytics.footnote', { rate: percent.format(analytics.consultationResolutionRate), experts: figure.format(analytics.approvedExperts) })}
            </Text>
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    heading: { ...typography.bodyStrong, color: colors.ink, marginBottom: space[2] },
    caption: { ...typography.caption, color: colors.ink2, marginBottom: space[2] },
    footnote: { ...typography.body, color: colors.ink2 },
  });
}
