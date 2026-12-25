// Expert analytics screen: consultation totals, average rating and a by-month bar chart.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { QueryState, ScreenScaffold } from '../../common/components';
import { BarChart } from '../../common/components/dashboards/BarChart';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { useExpertAnalytics } from '../../common/analytics';
import { withEmptyMonths } from '../utils/months';
import { useAuthStore } from '../../state/authStore';
import { useTheme, type Theme } from '../../theme';
import { formatMonth } from '../../utils/dates';
import { useExpertText } from '../i18n/translations';

// Shows the signed-in expert's consultation numbers; refreshes when opened.
export function ExpertAnalyticsScreen() {
  const t = useExpertText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const userId = useAuthStore(state => state.user?.id);
  const query = useExpertAnalytics(!!userId);
  const { data: analytics, refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  // Month names, with the months that had nothing drawn as 0: "Sep 4, Oct 0, Nov 2" reads as a run of months.
  const months = useMemo(
    () =>
      withEmptyMonths(analytics?.consultationsByMonth ?? []).map(m => ({
        label: formatMonth(m.month),
        value: m.value,
      })),
    [analytics],
  );
  const spoken = t('analytics.byMonthSpoken', {
    months: months.map(m => t('analytics.monthValue', { month: m.label, value: m.value })).join(t('analytics.listSeparator')),
  });

  return (
    <ScreenScaffold onRefresh={refetch} refreshing={query.isRefetching && !query.isPending} testID="expert-analytics">
      <QueryState query={query} failureTitle={t('analytics.failureTitle')}>
        {analytics ? (
          <>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <StatTile label={t('analytics.total')} value={analytics.totalConsultations} />
              </View>
              <View style={styles.stat}>
                <StatTile label={t('analytics.completed')} value={analytics.completedConsultations} />
              </View>
              <View style={styles.stat}>
                <StatTile
                  label={t('analytics.averageRating')}
                  value={analytics.reviewCount ? analytics.averageRating.toFixed(1) : null}
                  unit={analytics.reviewCount ? t('analytics.outOfFive') : undefined}
                  note={
                    analytics.reviewCount
                      ? t('analytics.fromReviews', { count: analytics.reviewCount })
                      : t('analytics.noReviews')
                  }
                />
              </View>
            </View>

            <Text style={styles.sectionTitle} accessibilityRole="header">
              {t('analytics.byMonth')}
            </Text>
            <BarChart data={months} accessibilityLabel={spoken} emptyMessage={t('analytics.noConsultations')} />
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    stat: { flexGrow: 1, flexBasis: '45%' },
    sectionTitle: { ...typography.title, color: colors.ink },
  });
}
