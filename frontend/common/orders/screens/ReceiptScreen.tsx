// The record of one order: its number, lines, charges, where it went and how it was paid (plan O6), which can be shared as
// text or saved as a PDF (U4).
import { useRoute } from '@react-navigation/native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, PriceBreakdown, QueryState, ScreenScaffold, StatusBadge } from '../../components';
import { usePaymentMethodName } from '../../payments';
import { useUnitLabel } from '../../reference-data';
import { DeliveryCard } from '../components/DeliveryCard';
import { useOrderDetail } from '../hooks/orders';
import { useReceiptSharing } from '../hooks/useReceiptSharing';
import { useOrdersText } from '../i18n/translations';
import { orderNumberLabel } from '../utils/orderNumber';
import type { ReceiptDocument } from '../utils/receiptDocument';
import { useTheme, type Theme } from '../../../theme';
import { formatWhen } from '../../../utils/dates';
import { formatAmount, formatRs } from '../../../utils/money';

export function ReceiptScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const unitLabel = useUnitLabel();
  const paymentMethodName = usePaymentMethodName();
  const { orderId } = useRoute<any>().params;
  const query = useOrderDetail(orderId);
  const { order, payment } = query.data ?? {};
  const { share, sharePdf, making } = useReceiptSharing(useTranslation().i18n.dir());

  const itemLabel = (item: NonNullable<typeof order>['order_items'][number]) =>
    `${formatAmount(item.quantity)} ${unitLabel(item.unit ?? item.listing?.unit)} × ${item.title ?? item.listing?.title ?? t('shared.listingRemoved')}`;

  // What is shared: the same facts the screen shows.
  const receipt = (): ReceiptDocument | null => {
    if (!order) return null;
    return {
      title: `ZaraiLink · ${t('delivery.orderNumber', { number: orderNumberLabel(order.order_number) })}`,
      sections: [
        {
          rows: [
            [t('receipt.placed'), formatWhen(order.created_at)],
            [t('shared.seller'), order.seller?.full_name || t('detail.theSeller')],
            [t('shared.buyer'), order.buyer?.full_name || t('detail.theBuyer')],
          ],
        },
        {
          rows: [
            ...order.order_items.map((item): [string, string] => [itemLabel(item), formatRs(item.unit_price * item.quantity)]),
            [t('receipt.products'), formatRs(order.product_subtotal)],
            [t('receipt.delivery'), formatRs(order.delivery_charge)],
            [t('receipt.total'), formatRs(order.total)],
          ],
        },
        {
          heading: t('receipt.payment'),
          rows: payment
            ? [[paymentMethodName(payment.method), formatRs(payment.amount)]]
            : [[t('receipt.payment'), t('receipt.noPayment')]],
        },
      ],
      note: t('receipt.note'),
    };
  };
  const shared = receipt();

  const line = (label: string, value: string) => (
    <View style={styles.row} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.label} numberOfLines={theme.singleLine}>
        {label}
      </Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );

  return (
    <ScreenScaffold onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <QueryState query={query} failureTitle={t('detail.loadFailed')}>
        {order ? (
          <>
            <Card style={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {t('delivery.orderNumber', { number: orderNumberLabel(order.order_number) })}
              </Text>
              <StatusBadge kind="order" status={order.status} />
              {line(t('receipt.placed'), formatWhen(order.created_at))}
              {line(t('shared.seller'), order.seller?.full_name || t('detail.theSeller'))}
              {line(t('shared.buyer'), order.buyer?.full_name || t('detail.theBuyer'))}
            </Card>

            <Card style={styles.card}>
              {order.order_items.map(item => (
                <View key={item.id} style={styles.row}>
                  <Text style={styles.value}>
                    {itemLabel(item)}
                  </Text>
                  <Text style={styles.figure}>{formatRs(item.unit_price * item.quantity)}</Text>
                </View>
              ))}
              <PriceBreakdown subtotal={order.product_subtotal} delivery={order.delivery_charge} total={order.total} />
            </Card>

            <DeliveryCard order={order} />

            <Card style={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {t('receipt.payment')}
              </Text>
              {payment ? (
                <>
                  {line(paymentMethodName(payment.method), formatRs(payment.amount))}
                  <StatusBadge kind="payment" status={payment.status} />
                </>
              ) : (
                <Text style={styles.value}>{t('receipt.noPayment')}</Text>
              )}
              {order.refund
                ? line(
                    t('afterSale.refundCard'),
                    t('afterSale.refundSent', {
                      amount: formatRs(order.refund.amount),
                      method: t(`afterSale.method.${order.refund.method}`),
                      when: formatWhen(order.refund.sent_at),
                    }),
                  )
                : null}
              <Text style={styles.label}>{t('receipt.note')}</Text>
            </Card>

            {shared ? (
              <>
                <Button label={t('receipt.savePdf')} loading={making} onPress={() => sharePdf(shared)} />
                <Button label={t('receipt.share')} variant="secondary" onPress={() => share(shared)} />
              </>
            ) : null}
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[2] },
    title: { ...typography.title, color: colors.ink },
    row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[3] },
    label: { ...typography.caption, color: colors.ink2 },
    value: { ...typography.body, flex: 1, color: colors.ink },
    figure: { ...typography.figure, color: colors.ink },
  });
}
