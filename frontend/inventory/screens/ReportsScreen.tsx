// Inventory: Reports tab with period reports, charts, exports and movement history.
import { FlashList } from '@shopify/flash-list';
import { Scale } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import {
  BarChart,
  Card,
  Chip,
  ListGroup,
  ListRow,
  ListRowIcon,
  ScreenState,
  SelectField,
  StatTile,
  StatusBadge,
  summarizeBars,
} from '../../common/components';
import { type Theme, useRoleAccent, useTheme } from '../../theme';
import { ExportButton } from '../components/ExportButton';
import { formatMoney, formatQuantity, formatReportRange } from '../components/format';
import { MovementHistory } from '../components/MovementHistory';
import { ScopeBar } from '../components/ScopeBar';
import { type RangePreset, RANGE_PRESETS, rangeFor } from '../components/reportRange';
import { buildReportView, type ChartTone, REPORT_NAMES, type ReportChart, type ReportRow } from '../components/reportView';
import { makeScreenStyles } from '../components/screenStyles';
import { useReport } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { usePakistanDay } from '../hooks/pakistanDay';
import { useInventoryText } from '../i18n/translations';
import type { PeriodReportName } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// The report choices: every period report plus the movement history.
type Choice = PeriodReportName | 'movements';
const CHOICES: readonly Choice[] = [...REPORT_NAMES, 'movements'];

/** One line of the report's table: a section heading, a row, or the words for an empty section. */
type Item =
  | { type: 'heading'; key: string; title: string }
  | { type: 'row'; key: string; row: ReportRow }
  | { type: 'empty'; key: string; text: string };

/**
 * Reports (B5, SRDS §17, §18, §25): pick a report and a period, read its chart and table, and export it as CSV. The
 * server computes every figure over whole UTC days; reconciliation, which has no period, has its own screen.
 */
export function ReportsScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Reports>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  // The report picker's choices, in the language shown.
  const choices = useMemo(() => CHOICES.map(id => ({ id, label: t(`reports.options.${id}`) })), [t]);
  const [choice, setChoice] = useState<Choice>('stock-summary');
  const [preset, setPreset] = useState<RangePreset>('30');

  // The report picker shown above every report.
  const header = (
    <View style={styles.header}>
      <ListGroup>
        <ListRow
          title={t('reports.reconciliation')}
          meta={t('reports.reconciliationMeta')}
          leading={<ListRowIcon icon={Scale} />}
          onPress={() => navigation.navigate(INVENTORY_ROUTES.Reconciliation)}
        />
      </ListGroup>
      <SelectField
        label={t('reports.report')}
        value={choice}
        options={choices}
        onSelect={id => setChoice(id as Choice)}
        searchable={false}
      />
    </View>
  );

  return (
    <View style={styles.screen}>
      {choice === 'movements' ? (
        <MovementHistory header={header} />
      ) : (
        <PeriodReport report={choice} preset={preset} onPreset={setPreset} header={header} />
      )}
    </View>
  );
}

interface PeriodReportProps {
  report: PeriodReportName;
  preset: RangePreset;
  onPreset: (preset: RangePreset) => void;
  header: React.ReactElement;
}

// Shows one period report: period picker, charts, totals and rows.
function PeriodReport({ report, preset, onPreset, header }: PeriodReportProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  // Recomputed with the preset and the UTC day: the query key (and the cached copy) stays the same through the day, and a
  // screen left open past UTC midnight moves "to" on to the new day (B5 verification).
  const today = usePakistanDay();
  // The dates the chosen preset covers.
  const range = useMemo(() => rangeFor(preset, new Date(`${today}T12:00:00Z`)), [preset, today]);
  const { scopeId } = useSelectedLocation();
  const [unit, setUnit] = useState<string>();
  const scope = useMemo(() => ({ locationId: scopeId, unit }), [scopeId, unit]);
  const result = useReport(report, range, scope);
  const { data, refetch, isRefetching, isPlaceholderData } = result;
  // The server names the units of a report that adds up products, and the one it used.
  const units = data && 'units' in data ? data.units : undefined;
  const counted = data && 'unit' in data ? data.unit : undefined;
  // The report data turned into what the screen draws.
  const view = useMemo(() => (data ? buildReportView(report, data, t) : null), [report, data, t]);

  const items = useMemo<Item[]>(
    () =>
      (view?.sections ?? []).flatMap(section => [
        { type: 'heading' as const, key: `h-${section.title}`, title: section.title },
        ...(section.rows.length === 0
          ? [{ type: 'empty' as const, key: `e-${section.title}`, text: section.empty }]
          : section.rows.map(row => ({ type: 'row' as const, key: `r-${section.title}-${row.key}`, row }))),
      ]),
    [view],
  );

  const toneColour: Record<ChartTone, string> = {
    accent: accent.mark,
    in: theme.colors.status.success.mark,
    warning: theme.colors.status.warning.mark,
  };

  // Draws one report chart.
  const renderChart = (chart: ReportChart) => {
    const format = chart.money ? formatMoney : (value: number) => formatQuantity(value);
    const summary = summarizeBars(chart.data, format);
    return (
      <Card key={chart.title} style={styles.card}>
        <Text style={styles.overline}>{chart.title}</Text>
        <BarChart
          data={chart.data}
          color={toneColour[chart.tone]}
          formatValue={format}
          emptyMessage={chart.empty}
          accessibilityLabel={summary ? `${chart.title}. ${summary}` : undefined}
        />
      </Card>
    );
  };

  // Draws one line of the report table.
  const renderItem = ({ item }: { item: Item }) => {
    if (item.type === 'heading') {
      return (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {item.title}
        </Text>
      );
    }
    if (item.type === 'empty') return <Text style={styles.caption}>{item.text}</Text>;
    const { row } = item;
    return (
      <View style={styles.tableRow}>
        <ListRow
          title={row.title}
          meta={row.meta}
          trailing={
            <>
              <Text style={styles.number}>{row.figure}</Text>
              {row.stock ? <StatusBadge kind="stock" status={row.stock} size="sm" /> : null}
            </>
          }
        />
      </View>
    );
  };

  return (
    <FlashList
      data={items}
      keyExtractor={item => item.key}
      getItemType={item => item.type}
      renderItem={renderItem}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={isRefetching && !isPlaceholderData} onRefresh={() => refetch()} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          <View>
            <Text style={styles.overline}>{t('reports.period')}</Text>
            {/* Five periods do not fit one row on a phone; a sideways row hid "Last month" off screen (B5 walk). */}
            <View style={styles.periods}>
              {RANGE_PRESETS.map(option => (
                <Chip
                  key={option}
                  label={t(`reportRange.${option}`)}
                  selected={option === preset}
                  onPress={() => onPreset(option)}
                />
              ))}
            </View>
            <Text style={styles.caption}>
              {isPlaceholderData
                ? t('reports.loadingPeriod')
                : formatReportRange(t, data?.from ?? range.from, data?.to ?? range.to)}
            </Text>
          </View>
          <ScopeBar units={units} unit={counted} onUnit={setUnit} />
          <ExportButton report={report} range={range} scope={scope} />
          {/* A failed refresh over a saved copy: the copy stays, with a banner that says it is old. */}
          {data && result.isError ? <ScreenState query={result} errorTitle={t('reports.refreshError')} /> : null}
          {view ? (
            <>
              {view.totals.length > 0 ? (
                <View style={styles.tiles}>
                  {view.totals.map(total => (
                    <StatTile key={total.label} label={total.label} value={total.value} />
                  ))}
                </View>
              ) : null}
              {view.note ? <Text style={styles.caption}>{view.note}</Text> : null}
              {view.charts.map(renderChart)}
            </>
          ) : null}
        </View>
      }
      ListEmptyComponent={view ? null : <ScreenState query={result} errorTitle={t('reports.error')} />}
    />
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return {
    ...makeScreenStyles(theme),
    list: { padding: theme.space[4], paddingBottom: theme.space[12] },
    header: { gap: theme.space[3], marginBottom: theme.space[3] },
    card: { gap: theme.space[2] },
    periods: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: theme.space[2], marginVertical: theme.space[2] },
    sectionTitle: { ...theme.typography.title, color: theme.colors.ink, marginTop: theme.space[3], marginBottom: theme.space[2] },
    tableRow: {
      borderBottomWidth: theme.borders.hairline,
      borderBottomColor: theme.colors.line,
    },
    // Figures in the mono face with tabular digits, so a column of numbers lines up digit under digit.
    number: { ...theme.typography.figure, color: theme.colors.ink, fontVariant: ['tabular-nums' as const] },
  };
}
