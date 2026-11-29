// Admin: abuse reports, to act on the reported item or dismiss the report.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Banner,
  Button,
  ChipRow,
  ListGroup,
  ListRow,
  QueryState,
  ScreenScaffold,
  Sheet,
  Spinner,
  StatusBadge,
  type ChipOption,
} from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { useTheme, type Theme } from '../../theme';
import { formatWhen } from '../../utils/dates';
import type { ReportStatus, ReportTargetType, ReportWithReporter } from '../types/reports';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { LoadMore } from '../components/LoadMore';
import { useDismissReport, useModerateReport, useReportPages, useReportTarget, type ReportTarget } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';

type FilterValue = ReportStatus | 'all';

// "Investigating" has no way in: nothing in the app or the API sets it, so a chip for it would always be empty (AD-13).
const FILTERS: FilterValue[] = ['open', 'resolved', 'dismissed', 'all'];

/** What the main action does for each kind of target, which `useModerateReport` carries out: the key of its text under
 * reports.remedy (its button, question, consequence, three reason chips and done message). A listing reported as a
 * "product" is the same listing. A reported review is hidden, never deleted (A7): an admin can restore it from Reviews. */
const REMEDY: Record<ReportTargetType, string> = {
  listing: 'listing',
  product: 'listing',
  user: 'user',
  expert: 'expert',
  review: 'review',
  message: 'message',
};
const REASON_KEYS = ['a', 'b', 'c'];
const DISMISS_REASON_KEYS = ['rules', 'unconfirmed', 'handled'];
const MIN_REASON = 5;

/** The reports people sent about listings, users, reviews and messages (SRDS §8). A row opens the reported item with the
 * reason it was reported; from there the admin acts on it or dismisses the report, and either way writes down why, which
 * the audit log keeps as the report's notes (BR-15). */
export function ReportsScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const filterOptions: ChipOption<FilterValue>[] = FILTERS.map(value => ({
    value,
    label: value === 'all' ? t('reports.all') : statusMeta('report', value).label,
  }));
  // One remedy's text: `remedy(report, 'label')` is "Hide listing".
  const remedy = (report: ReportWithReporter, part: string, options: Record<string, unknown> = {}) =>
    t(`reports.remedy.${REMEDY[report.target_type]}.${part}`, options);
  const [filter, setFilter] = useState<FilterValue>('open');
  const query = useReportPages(filter === 'all' ? undefined : filter, false);
  const { rows, refetch } = query;
  const [selected, setSelected] = useState<ReportWithReporter | null>(null);
  const [action, setAction] = useState<AdminAction | null>(null);
  const target = useReportTarget(selected);
  const moderate = useModerateReport();
  const dismiss = useDismissReport();

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Prepares the confirm sheet for the action that fixes the reported item.
  const askRemedy = (report: ReportWithReporter) => {
    const name = target.data && !target.data.unavailable ? target.data.heading : t('reports.thisItem');
    setSelected(null);
    setAction({
      title: remedy(report, 'title', { name }),
      message: remedy(report, 'message', { name }),
      confirmLabel: remedy(report, 'label'),
      destructive: true,
      reason: {
        label: t('reports.why'),
        chips: REASON_KEYS.map(key => remedy(report, `reasons.${key}`)),
        minLength: MIN_REASON,
        helper: t('reports.whyHelper'),
      },
      run: reason => moderate.mutateAsync({ report, notes: reason }),
      done: remedy(report, 'done'),
    });
  };

  // Prepares the confirm sheet to dismiss the report.
  const askDismiss = (report: ReportWithReporter) => {
    setSelected(null);
    setAction({
      title: t('reports.dismissTitle'),
      message: t('reports.dismissMessage'),
      confirmLabel: t('reports.dismiss'),
      reason: {
        label: t('reports.why'),
        chips: DISMISS_REASON_KEYS.map(key => t(`reports.dismissReasons.${key}`)),
        minLength: MIN_REASON,
        helper: t('reports.whyHelper'),
      },
      run: reason => dismiss.mutateAsync({ reportId: report.id, notes: reason }),
      done: t('reports.dismissed'),
    });
  };

  const waiting = selected?.status === 'open' || selected?.status === 'investigating';

  return (
    <>
      <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
        <ChipRow options={filterOptions} value={filter} onChange={setFilter} />
        <QueryState
          query={query}
          failureTitle={t('reports.failed')}
          isEmpty={rows.length === 0 && !query.hasNextPage && !query.isFetching}
          empty={
            filter === 'open'
              ? { title: t('reports.emptyOpen'), description: t('reports.emptyOpenHint') }
              : { title: t(`reports.empty.${filter}`) }
          }
        >
          <ListGroup>
            {rows.map(report => (
              <ListRow
                key={report.id}
                title={report.reason}
                meta={t('reports.rowMeta', { name: report.reporter?.full_name || t('reports.unknown'), when: formatWhen(report.created_at) })}
                status={
                  <View style={styles.badges}>
                    <Badge label={t(`reports.kind.${report.target_type}`)} tone="neutral" />
                    {report.status !== 'open' ? <StatusBadge kind="report" status={report.status} /> : null}
                  </View>
                }
                onPress={() => setSelected(report)}
              />
            ))}
          </ListGroup>
          <LoadMore hasMore={!!query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => query.fetchNextPage()} noun={t('reports.noun')} />
        </QueryState>
      </ScreenScaffold>

      <Sheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? t(`reports.sheetTitle.${selected.target_type}`) : t('reports.report')}
        footer={
          selected && waiting ? (
            <View style={styles.footer}>
              <Button label={remedy(selected, 'label')} variant="danger" size="lg" onPress={() => askRemedy(selected)} />
              <Button label={t('reports.dismiss')} variant="secondary" onPress={() => askDismiss(selected)} />
            </View>
          ) : undefined
        }
      >
        {selected ? (
          <View style={styles.sheetBody}>
            <TargetSummary query={target} styles={styles} failedTitle={t('reports.targetFailed')} retryLabel={t('reports.retry')} />
            <View>
              <Text style={styles.label}>{t('reports.reportedBecause')}</Text>
              <Text style={styles.value}>{selected.reason}</Text>
              <Text style={styles.meta}>
                {t('reports.by', { name: selected.reporter?.full_name || t('reports.unknown'), when: formatWhen(selected.created_at) })}
              </Text>
            </View>
            {selected.status !== 'open' && selected.status !== 'investigating' ? (
              <View>
                <StatusBadge kind="report" status={selected.status} />
                {selected.resolution_notes ? <Text style={styles.value}>{selected.resolution_notes}</Text> : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}

// Shows a short summary of the reported item inside the report sheet.
function TargetSummary({
  query,
  styles,
  failedTitle,
  retryLabel,
}: {
  query: ReturnType<typeof useReportTarget>;
  styles: ReturnType<typeof makeStyles>;
  failedTitle: string;
  retryLabel: string;
}) {
  if (query.isPending) return <Spinner />;
  if (query.isError || !query.data) return <Banner tone="danger" title={failedTitle} actionLabel={retryLabel} onAction={() => query.refetch()} />;
  const data: ReportTarget = query.data;
  return (
    <View>
      <Text style={styles.heading} accessibilityRole="header">
        {data.heading}
      </Text>
      {data.body ? <Text style={styles.value}>{data.body}</Text> : null}
      {data.facts.map(fact => (
        <Text key={fact} style={styles.meta}>
          {fact}
        </Text>
      ))}
    </View>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
    footer: { gap: space[2] },
    sheetBody: { gap: space[4] },
    heading: { ...typography.title, color: colors.ink },
    label: { ...typography.caption, color: colors.ink3 },
    value: { ...typography.body, color: colors.ink, marginTop: space[1] },
    meta: { ...typography.caption, color: colors.ink2, marginTop: space[1] },
  });
}
