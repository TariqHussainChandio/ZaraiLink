// Vertical timeline of an order's steps with the time each was reached.
import { Ban, Check, Gavel, Hourglass, PackageX, Receipt, TriangleAlert, Undo2, X, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { statusMeta } from '../constants/status';
import { useCommonText } from '../../config/commonText';
import type { OrderStatus } from '../orders';
import { type Theme, useTheme } from '../../theme';

// The order's path (D5): dispatch, when the goods and the stock leave the seller, comes before completion. Each step's
// word is a text key under `timeline.` in the common namespace, read at render time (D21).
const STEPS: [OrderStatus, string][] = [
  ['pending', 'timeline.pending'],
  ['confirmed', 'timeline.confirmed'],
  ['processing', 'timeline.processing'],
  ['ready', 'timeline.ready'],
  ['dispatched', 'timeline.dispatched'],
  ['delivered', 'timeline.delivered'],
  ['completed', 'timeline.completed'],
];

const STOPS: Partial<Record<OrderStatus, { label: string; icon: LucideIcon; solid: boolean }>> = {
  cancelled: { label: 'timeline.cancelled', icon: X, solid: false },
  rejected: { label: 'timeline.rejected', icon: Ban, solid: true },
  expired: { label: 'timeline.expired', icon: Hourglass, solid: false },
  payment_failed: { label: 'timeline.payment_failed', icon: TriangleAlert, solid: true },
  delivery_failed: { label: 'timeline.delivery_failed', icon: PackageX, solid: false },
  returned: { label: 'timeline.returned', icon: Undo2, solid: false },
};

// After completion a buyer may dispute the order, and an admin settles it for the buyer (`refunded`) or closes it as
// completed: the order service's transitions. BR-11: the step is named for the decision, not "Refunded", because the
// seller pays any refund directly and ZaraiLink never holds the money (the label matches `statusMeta`). These orders went the whole way first, so every step is done and the aftermath follows.
const DISPUTE: [OrderStatus, string, LucideIcon] = ['disputed', 'timeline.disputed', Gavel];
const REFUND: [OrderStatus, string, LucideIcon] = ['refunded', 'timeline.refunded', Receipt];
const AFTER: Partial<Record<OrderStatus, [OrderStatus, string, LucideIcon][]>> = {
  disputed: [DISPUTE],
  refunded: [DISPUTE, REFUND],
};

export interface OrderTimelineProps {
  status: OrderStatus;
  /** When each status was reached, from the order's history. */
  reachedAt?: Partial<Record<OrderStatus, string>>;
}

type State = 'done' | 'now' | 'todo' | 'stopped' | 'ended' | 'flagged';
type Row = { state: State; label: string; time?: string; icon?: LucideIcon };

/** An order's steps, with the time each was reached; where it stopped, the stop is its own final step. */
export function OrderTimeline({ status, reachedAt = {} }: OrderTimelineProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useCommonText();
  const stop = STOPS[status];
  const after = AFTER[status];
  const current = STEPS.findIndex(([s]) => s === status);
  // Builds a "done" row for a step the order has passed.
  const reached = ([s, key]: [OrderStatus, string]): Row => ({ state: 'done', label: t(key), time: reachedAt[s], icon: Check });

  const rows: Row[] = [];
  if (stop) {
    // Stopped early: only the steps it reached, then the stop as its own final step.
    STEPS.filter(([s]) => reachedAt[s]).forEach(step => rows.push(reached(step)));
    rows.push({ state: stop.solid ? 'stopped' : 'ended', label: t(stop.label), time: reachedAt[status], icon: stop.icon });
  } else if (after) {
    // Disputed or refunded: the whole path was done first. An open dispute is the current step; a refund closes it, so
    // a refunded order's dispute is past and neutral.
    // A contested failed delivery never reached the steps after dispatch.
    if (reachedAt.delivery_failed) {
      STEPS.filter(([s]) => reachedAt[s]).forEach(step => rows.push(reached(step)));
      rows.push({ state: 'ended', label: t('timeline.delivery_failed'), time: reachedAt.delivery_failed, icon: PackageX });
    } else {
      STEPS.forEach(step => rows.push(reached(step)));
    }
    after.forEach(([s, key, icon]) => rows.push({ state: status === 'disputed' ? 'flagged' : 'ended', label: t(key), time: reachedAt[s], icon }));
  } else if (current >= 0) {
    STEPS.forEach(([s, key], i) => {
      const state: State = i < current || status === 'completed' ? 'done' : i === current ? 'now' : 'todo';
      rows.push({ state, label: t(key), time: reachedAt[s], icon: state === 'done' ? Check : undefined });
    });
  } else {
    // A status this build does not know yet: the steps it reached, then the status, in its own word, as the current
    // step; never "nothing started".
    STEPS.filter(([s]) => reachedAt[s]).forEach(step => rows.push(reached(step)));
    rows.push({ state: 'now', label: statusMeta('order', status).label, time: reachedAt[status] });
  }

  return (
    // On Android a view that only carries layout is flattened away, taking its accessibility props with it: the list
    // keeps a native view (collapsable={false}) and each step is one accessible stop that reads its label.
    <View accessibilityRole="list" collapsable={false}>
      {rows.map((row, i) => {
        const last = i === rows.length - 1;
        const Icon = row.icon;
        const isCurrent = row.state === 'now' || row.state === 'flagged';
        // TalkBack hears each step's state, not only its colour: done, the current step, or still to come.
        const spoken = row.state === 'done' ? t('timeline.spokenDone') : isCurrent ? t('timeline.spokenCurrent') : row.state === 'todo' ? t('timeline.spokenTodo') : '';
        return (
          <View
            key={row.label}
            style={styles.step}
            accessible
            accessibilityLabel={[row.label, row.time, spoken].filter(Boolean).join(', ')}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, styles[row.state]]}>{Icon ? <Icon color={dotIcon(theme, row.state)} size={theme.size.iconSm} strokeWidth={theme.size.iconStrokeBold} /> : null}</View>
              {last ? null : <View style={[styles.line, row.state === 'done' && styles.lineDone]} />}
            </View>
            <View style={styles.text}>
              <Text style={[isCurrent ? styles.labelNow : styles.label, row.state === 'todo' && styles.todoText]}>{theme.fitText(row.label)}</Text>
              {row.time ? <Text style={styles.time}>{row.time}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Icon colour inside a step's dot, by the step's state.
function dotIcon({ colors }: Theme, state: State): string {
  return state === 'now' || state === 'todo' ? colors.status.info.mark : colors.onAccent;
}

// Theme-based styles for the timeline.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme) {
  const dot = size.iconMd;
  return StyleSheet.create({
    step: { flexDirection: 'row', gap: space[3] },
    rail: { width: dot, alignItems: 'center' },
    dot: {
      width: dot,
      height: dot,
      borderRadius: radius.pill,
      borderWidth: borders.selected,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    done: { backgroundColor: colors.status.success.mark, borderColor: colors.status.success.mark },
    now: { borderColor: colors.status.info.mark, backgroundColor: colors.status.info.soft },
    todo: {},
    todoText: { color: colors.ink3 },
    stopped: { backgroundColor: colors.status.danger.fill, borderColor: colors.status.danger.fill },
    ended: { backgroundColor: colors.status.neutral.mark, borderColor: colors.status.neutral.mark },
    flagged: { backgroundColor: colors.status.warning.mark, borderColor: colors.status.warning.mark },
    line: { flex: 1, width: borders.selected, minHeight: space[5], backgroundColor: colors.line },
    lineDone: { backgroundColor: colors.status.success.mark },
    text: { flex: 1, paddingBottom: space[4], gap: space[1] },
    label: { ...typography.body, color: colors.ink },
    labelNow: { ...typography.bodyStrong, color: colors.ink },
    time: { ...typography.caption, color: colors.ink3 },
  });
}
