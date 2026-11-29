// Inventory: reconciliation screen checking the ledger adds up to the stock on hand.
import { FlashList } from '@shopify/flash-list';
import { Scale } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { Button, Card, EmptyState, ScreenState, StatusBadge } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { ExportButton } from '../components/ExportButton';
import { formatDateTime, formatNet, formatQuantity } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { useReconciliationReport } from '../hooks/inventory';
import { useLookups } from '../hooks/lookups';
import { useInventoryText } from '../i18n/translations';
import type { ReconciliationReportRow } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// The SRDS §25 terms, in the order the identity adds them; each one's words are `reconciliation.terms.<term>` (D21).
// Each is already signed by the server (sales and losses negative), so the ledger total is their sum and must equal the
// stock on hand.
const TERMS = [
  'marketplace_sales',
  'local_sales',
  'adjustments',
  'restocks_and_purchases',
  'losses',
  'transfers',
  'other',
] as const satisfies readonly (keyof ReconciliationReportRow)[];

/**
 * Reconciliation (SRDS §25): for every product, whether its ledger adds up to the stock on hand, over all time. The
 * server sorts the products that do not add up first, since they are what the dealer has to look into (a marketplace
 * sync still pending, SRDS §53.39, or stock changed outside the stock functions).
 */
export function ReconciliationScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Reconciliation>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const result = useReconciliationReport();
  const { data, refetch, isRefetching } = result;
  const { productById } = useLookups();
  const rows = data?.rows ?? [];

  // One product's reconciliation card.
  const renderRow = ({ item: row }: { item: ReconciliationReportRow }) => {
    const unit = productById.get(row.product_id)?.unit;
    const status = row.balanced ? 'balanced' : 'unbalanced';
    const outBy = t('reconciliation.outBy', { quantity: `${formatNet(row.current_stock - row.ledger_total)}${unit ? ` ${unit}` : ''}` });
    // One stop per product for TalkBack (A8: about twenty before): the verdict and the stock first, then each term.
    const spoken = [
      t('reconciliation.onHandSpoken', {
        name: row.name,
        verdict: row.balanced ? t('reconciliation.balanced') : outBy,
        quantity: formatQuantity(row.current_stock, unit),
      }),
      row.balanced ? null : t('reconciliation.ledgerTotalSpoken', { quantity: formatQuantity(row.ledger_total, unit) }),
      ...TERMS.map(term => `${t(`reconciliation.terms.${term}`)} ${formatNet(Number(row[term]))}`),
    ]
      .filter(Boolean)
      .join(', ');
    return (
      <Card style={styles.card}>
        <View accessible accessibilityLabel={spoken} style={styles.facts}>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.caption}>{row.sku}</Text>
          </View>
          <StatusBadge kind="reconciliation" status={status} size="sm" />
        </View>
        {TERMS.map(term => (
          <View key={term} style={styles.line}>
            <Text style={styles.caption}>{t(`reconciliation.terms.${term}`)}</Text>
            <Text style={styles.number}>{formatNet(Number(row[term]))}</Text>
          </View>
        ))}
        <View style={[styles.line, styles.total]}>
          <Text style={styles.body}>{t('reconciliation.ledgerTotal')}</Text>
          <Text style={styles.number}>{formatQuantity(row.ledger_total, unit)}</Text>
        </View>
        <View style={styles.line}>
          <Text style={styles.body}>{t('reconciliation.stockOnHand')}</Text>
          <Text style={[styles.number, !row.balanced && styles.mismatch]}>{formatQuantity(row.current_stock, unit)}</Text>
        </View>
        {row.balanced ? null : (
          // How far the stock is from what the ledger explains: positive means more on hand than the movements account for.
          <Text style={[styles.body, styles.mismatch]}>{outBy}</Text>
        )}
        </View>
        {row.balanced ? null : (
          <Button
            label={t('reconciliation.seeHistory')}
            variant="quiet"
            size="sm"
            fullWidth={false}
            accessibilityLabel={t('reconciliation.seeHistoryOf', { name: row.name })}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Movements, { productId: row.product_id })}
          />
        )}
      </Card>
    );
  };

  return (
    <View style={styles.screen}>
      <FlashList
        data={rows}
        keyExtractor={row => row.product_id}
        renderItem={renderRow}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            {data ? (
              <>
                <Text style={styles.body}>
                  {data.unbalanced === 0
                    ? t('reconciliation.allBalanced')
                    : t('reconciliation.unbalanced', { count: data.unbalanced, total: rows.length })}
                </Text>
                <Text style={styles.caption}>{t('reconciliation.checked', { date: formatDateTime(data.generated_at) })}</Text>
              </>
            ) : null}
            <ExportButton report="reconciliation" />
            {data && result.isError ? <ScreenState query={result} errorTitle={t('reconciliation.refreshError')} /> : null}
          </View>
        }
        ListEmptyComponent={
          data ? (
            <EmptyState icon={Scale} title={t('reconciliation.emptyTitle')} description={t('reconciliation.emptyDescription')} />
          ) : (
            <ScreenState query={result} errorTitle={t('reconciliation.error')} />
          )
        }
      />
    </View>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return {
    ...makeScreenStyles(theme),
    list: { padding: theme.space[4], paddingBottom: theme.space[12] },
    header: { gap: theme.space[3], marginBottom: theme.space[3] },
    card: { gap: theme.space[1], marginBottom: theme.space[3] },
    facts: { gap: theme.space[1] },
    name: { ...theme.typography.bodyStrong, color: theme.colors.ink },
    line: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
    total: {
      borderTopWidth: theme.borders.hairline,
      borderTopColor: theme.colors.line,
      paddingTop: theme.space[1],
      marginTop: theme.space[1],
    },
    // Figures in the mono face with tabular digits, so the terms line up digit under digit.
    number: { ...theme.typography.figure, color: theme.colors.ink, fontVariant: ['tabular-nums' as const] },
    mismatch: { color: theme.colors.status.danger.ink },
  };
}
