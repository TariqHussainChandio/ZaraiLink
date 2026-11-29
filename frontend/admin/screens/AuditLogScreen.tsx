// Admin: the audit log of every admin action (BR-15), grouped by day and filterable.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar, ListGroup, ListRow, QueryState, ScreenScaffold, SelectField, Sheet, TextField } from '../../common/components';
import { useTheme, type Theme } from '../../theme';
import { formatDay, formatTime, formatWhen } from '../../utils/dates';
import { LoadMore } from '../components/LoadMore';
import { useAuditEvents, useAuditLogPages } from '../hooks/admin';
import type { AuditLogEntryWithActor } from '../types/audit';
import { changeSummary, describeAudit } from '../utils/auditText';
import { type AdminText, useAdminText } from '../i18n/translations';

// The event filter's "every event" option; never an SRDS §51 event name, which are lower_snake_case.
const ALL = 'all';
const DAY_MS = 24 * 60 * 60 * 1000;

/** The heading over a day's entries: "Today", "Yesterday", then the date. */
function dayHeading(t: AdminText, iso: string, now: Date): string {
  const date = new Date(iso);
  if (date.toDateString() === now.toDateString()) return t('auditLog.today');
  if (date.toDateString() === new Date(now.getTime() - DAY_MS).toDateString()) return t('auditLog.yesterday');
  return formatDay(date, { now });
}

interface Described {
  entry: AuditLogEntryWithActor;
  sentence: string;
  summary: string | null;
  reason: string | null;
}

/**
 * Every admin action, newest first, in plain words (BR-15, SRDS §51). The event filter asks the server for one §51 event,
 * from the list of event names the API publishes (/admin/audit-events), so no matching entry is missed past the first
 * page; the search box looks through the pages already loaded.
 */
export function AuditLogScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const [event, setEvent] = useState(ALL);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AuditLogEntryWithActor | null>(null);
  const events = useAuditEvents();

  const needle = search.trim().toLowerCase();
  const query = useAuditLogPages({ action: event === ALL ? undefined : event }, needle.length > 0);
  const { rows, refetch } = query;

  const eventOptions = useMemo(
    () => [{ id: ALL, label: t('auditLog.everyEvent') }, ...(events.data ?? []).map(e => ({ id: e.name, label: e.label }))],
    [events.data, t],
  );

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Built each render, not memoised: the sentences are in the current language, and a memo keyed on the rows would keep
  // the last language's words after a switch. A few hundred loaded rows at most.
  const described: Described[] = rows
    .map(entry => {
      const d = describeAudit(entry);
      return { entry, sentence: d.sentence, summary: changeSummary(d), reason: d.reason };
    })
    .filter(item => !needle || `${item.sentence} ${item.reason ?? ''}`.toLowerCase().includes(needle));

  const now = new Date();
  const days: { heading: string; items: Described[] }[] = [];
  for (const item of described) {
    const heading = dayHeading(t, item.entry.created_at, now);
    const last = days[days.length - 1];
    if (last?.heading === heading) last.items.push(item);
    else days.push({ heading, items: [item] });
  }

  const detail = selected ? describeAudit(selected) : null;

  return (
    <>
      <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
        <TextField label={t('auditLog.searchLabel')} placeholder={t('auditLog.searchPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} />
        <SelectField
          label={t('auditLog.event')}
          value={event}
          options={eventOptions}
          onSelect={setEvent}
          loading={events.isPending}
          searchable={eventOptions.length > 8}
        />
        <QueryState
          query={query}
          failureTitle={t('auditLog.failed')}
          isEmpty={described.length === 0 && !query.hasNextPage && !query.isFetching}
          empty={
            event === ALL && !needle
              ? { title: t('auditLog.emptyTitle'), description: t('auditLog.emptyHint') }
              : { title: t('auditLog.noMatchTitle'), description: t('auditLog.noMatchHint') }
          }
        >
          {days.map(day => (
            <View key={day.heading} style={styles.day}>
              <Text style={styles.heading} accessibilityRole="header">
                {day.heading}
              </Text>
              <ListGroup>
                {day.items.map(item => (
                  <ListRow
                    key={item.entry.id}
                    leading={<Avatar name={item.entry.actor?.full_name} size={theme.size.avatarSm} />}
                    title={item.sentence}
                    meta={[formatTime(item.entry.created_at), item.summary, item.reason ? t('auditLog.quoted', { reason: item.reason }) : null].filter(Boolean).join(' · ')}
                    onPress={() => setSelected(item.entry)}
                  />
                ))}
              </ListGroup>
            </View>
          ))}
          <LoadMore hasMore={!!query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => query.fetchNextPage()} noun={t('auditLog.olderEntries')} />
        </QueryState>
      </ScreenScaffold>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={t('auditLog.whatHappened')}>
        {selected && detail ? (
          <View style={styles.sheetBody}>
            <Text style={styles.sentence}>{detail.sentence}</Text>
            <Text style={styles.meta}>{formatWhen(selected.created_at)}</Text>
            {detail.changes.length > 0 ? (
              <View>
                <Text style={styles.heading} accessibilityRole="header">
                  {t('auditLog.changed')}
                </Text>
                {detail.changes.map(change => (
                  <Text key={change.label} style={styles.line}>
                    {change.from !== null
                      ? t('auditLog.changeFromTo', { label: change.label, from: change.from, to: change.to })
                      : t('auditLog.changeTo', { label: change.label, to: change.to })}
                  </Text>
                ))}
              </View>
            ) : null}
            {detail.reason ? (
              <View>
                <Text style={styles.heading} accessibilityRole="header">
                  {t('auditLog.reasonGiven')}
                </Text>
                <Text style={styles.line}>{detail.reason}</Text>
              </View>
            ) : null}
            <Text style={styles.meta}>{`${detail.item}${selected.target_id ? ` ${selected.target_id.slice(0, 8)}` : ''}`}</Text>
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    day: { marginBottom: space[4] },
    heading: { ...typography.bodyStrong, color: colors.ink2, marginBottom: space[2] },
    sheetBody: { gap: space[4] },
    sentence: { ...typography.title, color: colors.ink },
    line: { ...typography.body, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink2 },
  });
}
