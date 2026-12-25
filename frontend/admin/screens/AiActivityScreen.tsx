// Admin: AI module activity: scans, failures, low-confidence results and referrals.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScanSearch } from 'lucide-react-native';
import { Card, EmptyState, ListRow, ScreenState } from '../../common/components';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { useTheme, type Theme } from '../../theme';
import { useAiActivity } from '../hooks/admin';
import type { AiActivity } from '../types/ai';
import { useAdminText } from '../i18n/translations';

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
const count = new Intl.NumberFormat(undefined);
// The server counts by UTC day, so the date is shown in UTC too; local time could put a day's counts under the next.
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const sinceLabel = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * The AI module at a glance (SRDS §37): scans, failures, low-confidence results and expert referrals over the recent
 * window, then the same per day. Counts only: the admin sees no image and no farmer here.
 */
export function AiActivityScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const query = useAiActivity();
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  return (
    <View style={styles.screen}>
      <ScreenState query={query} errorTitle={t('aiActivity.failed')}>
        {data => <AiActivityBody data={data} />}
      </ScreenState>
    </View>
  );
}

// Shows the totals and the per-day counts once the data has loaded.
function AiActivityBody({ data }: { data: AiActivity }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  // Most recent day first.
  const days = [...data.days].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.intro}>
        {t('aiActivity.window', { days: data.window_days, since: sinceLabel.format(new Date(data.since)) })}
      </Text>
      <View style={styles.tiles}>
        <StatTile label={t('aiActivity.scans')} value={data.scans} accent={theme.colors.module.ai} />
        <StatTile label={t('aiActivity.failedScans')} value={data.failed} accent={theme.colors.module.ai} />
        <StatTile
          label={t('aiActivity.lowConfidence')}
          value={percent.format(data.low_confidence_share)}
          note={t('aiActivity.lowConfidenceNote', { low: count.format(data.low_confidence), predicted: count.format(data.predicted) })}
          accent={theme.colors.module.ai}
        />
        <StatTile label={t('aiActivity.referrals')} value={data.referrals} accent={theme.colors.module.expert} />
      </View>

      <Text style={styles.sectionTitle}>{t('aiActivity.byDay')}</Text>
      {days.length === 0 ? (
        <EmptyState title={t('aiActivity.empty')} icon={ScanSearch} />
      ) : (
        <Card>
          {days.map(day => (
            <ListRow
              key={day.date}
              title={dayLabel.format(new Date(`${day.date}T00:00:00Z`))}
              meta={[
                t('aiActivity.day.scans', { n: count.format(day.scans) }),
                t('aiActivity.day.failed', { n: count.format(day.failed) }),
                t('aiActivity.day.lowConfidence', { n: count.format(day.low_confidence) }),
                t('aiActivity.day.referrals', { n: count.format(day.referrals) }),
              ].join(' · ')}
            />
          ))}
        </Card>
      )}
    </ScrollView>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.surface },
    content: { padding: space[4], gap: space[3] },
    intro: { ...typography.caption, color: colors.ink2 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    sectionTitle: { ...typography.bodyStrong, color: colors.ink, marginTop: space[3] },
  });
}
