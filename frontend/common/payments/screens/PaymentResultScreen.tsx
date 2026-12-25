// Screen showing whether a payment went through or failed.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Button,
  Card,
  PriceBreakdown,
  QueryState,
  ScreenScaffold,
  StatusBadge,
} from '../../components';
import { ORDERS_ROUTES } from '../../constants/routes';
import { useOrderPaymentContext } from '../../orders';
import { usePayment, usePaymentTransactions } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { usePaymentMethodName } from '../methods';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { isGatewayPayment, type PaymentStatus } from '../types/payments';
import { formatWhen } from '../../../utils/dates';
import { formatRs } from '../../../utils/money';
import { statusMeta } from '../../constants/status';

// Each outcome says what it means and what to do next. ZaraiLink never holds the money (BR-11), so a refund is the seller
// returning it, not the platform. The words are `result.<status>.title` and `.description` in the payments i18n files.
const RESULT_STATUSES: Record<PaymentStatus, true> = {
  successful: true,
  failed: true,
  cancelled: true,
  refunded: true,
  pending: true,
  processing: true,
};

// Shows the payment result and a way back to the order.
export function PaymentResultScreen({
  route,
  navigation,
}: OrdersScreenProps<'PaymentResult'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const { paymentId } = route.params;
  const paymentMethodName = usePaymentMethodName();
  const query = usePayment(paymentId);
  const payment = query.data;
  const gateway = payment !== undefined && isGatewayPayment(payment);
  // The receipt's history and the reason a payment was declined come from the payment's own events.
  const events = usePaymentTransactions(paymentId).data;
  const order = useOrderPaymentContext(payment?.order_id ?? '');

  // A status this build does not know yet reads as its own word instead of crashing (statusMeta).
  const copy = !payment
    ? null
    : Object.prototype.hasOwnProperty.call(RESULT_STATUSES, payment.status)
      ? {
          title: t(
            gateway
              ? `result.gateway.${payment.status}.title`
              : `result.${payment.status}.title`,
          ),
          description: t(
            gateway
              ? `result.gateway.${payment.status}.description`
              : `result.${payment.status}.description`,
          ),
        }
      : {
          title: statusMeta('payment', payment.status).label,
          description: t('result.updated'),
        };

  // The gateway's receipt: what was paid with, the reference, why it was declined, and the history (oldest first).
  const timeline = [...(events ?? [])].reverse();
  const authorised = timeline.find(
    event => event.event_type === 'sandbox_authorised',
  );
  const declined = timeline.find(
    event => event.event_type === 'sandbox_declined',
  );
  const account =
    typeof authorised?.payload?.last4 === 'string'
      ? `•••• ${authorised.payload.last4}`
      : null;
  const reasonKey =
    typeof declined?.payload?.reason === 'string'
      ? declined.payload.reason
      : null;

  return (
    <ScreenScaffold>
      <QueryState query={query} failureTitle={t('result.loadFailed')}>
        {payment && copy ? (
          <>
            <Card style={styles.card}>
              <StatusBadge kind="payment" status={payment.status} />
              <Text style={styles.title} accessibilityRole="header">
                {copy.title}
              </Text>
              <Text style={styles.description}>{copy.description}</Text>
              {order.data ? (
                <PriceBreakdown
                  subtotal={order.data.productSubtotal}
                  delivery={order.data.deliveryCharge}
                  total={payment.amount}
                />
              ) : (
                <Text style={styles.amount}>{formatRs(payment.amount)}</Text>
              )}
            </Card>
            {gateway ? (
              <Card style={styles.card}>
                <Text style={styles.cardTitle} accessibilityRole="header">
                  {t('receipt.title')}
                </Text>
                {reasonKey && payment.status === 'failed' ? (
                  <Text style={styles.description}>
                    {t(`receipt.reason.${reasonKey}`)}
                  </Text>
                ) : null}
                <ReceiptRow
                  label={t('receipt.method')}
                  value={paymentMethodName(payment.method)}
                />
                {account ? (
                  <ReceiptRow label={t('receipt.account')} value={account} />
                ) : null}
                {payment.provider_transaction_ref ? (
                  <ReceiptRow
                    label={t('receipt.reference')}
                    value={payment.provider_transaction_ref}
                  />
                ) : null}
                <Text style={styles.cardTitle} accessibilityRole="header">
                  {t('receipt.history')}
                </Text>
                {timeline.map(event => (
                  <ReceiptRow
                    key={event.id}
                    label={t(`receipt.events.${event.event_type}`)}
                    value={formatWhen(event.created_at)}
                  />
                ))}
              </Card>
            ) : null}
            {gateway && payment.status === 'failed' ? (
              <Button
                label={t('receipt.tryAgain')}
                onPress={() =>
                  navigation.replace(ORDERS_ROUTES.PaymentMethod, {
                    orderId: payment.order_id,
                  })
                }
              />
            ) : null}
            <Button
              label={t('shared.backToOrder')}
              onPress={() =>
                navigation.reset({
                  index: 1,
                  routes: [
                    { name: ORDERS_ROUTES.OrderHistory },
                    {
                      name: ORDERS_ROUTES.OrderDetail,
                      params: { orderId: payment.order_id },
                    },
                  ],
                })
              }
            />
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// One line of the receipt: what it is on the left, its value on the right.
function ReceiptRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    cardTitle: { ...typography.bodyStrong, color: colors.ink },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: space[3],
    },
    rowLabel: { ...typography.body, flex: 1, color: colors.ink2 },
    rowValue: { ...typography.bodyStrong, color: colors.ink },
    card: { gap: space[3] },
    title: { ...typography.titleLg, color: colors.ink },
    description: { ...typography.body, color: colors.ink },
    amount: { ...typography.figureLg, color: colors.ink },
  });
}
