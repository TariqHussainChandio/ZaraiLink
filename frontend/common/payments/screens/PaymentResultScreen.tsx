// Screen showing whether a payment went through or failed.
import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button, Card, PriceBreakdown, QueryState, ScreenScaffold, StatusBadge } from '../../components';
import { ORDERS_ROUTES } from '../../constants/routes';
import { useOrderPaymentContext } from '../../orders';
import { usePayment } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import type { PaymentStatus } from '../types/payments';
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
export function PaymentResultScreen({ route, navigation }: OrdersScreenProps<'PaymentResult'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const { paymentId } = route.params;
  const query = usePayment(paymentId);
  const payment = query.data;
  const order = useOrderPaymentContext(payment?.order_id ?? '');

  // A status this build does not know yet reads as its own word instead of crashing (statusMeta).
  const copy = !payment
    ? null
    : Object.prototype.hasOwnProperty.call(RESULT_STATUSES, payment.status)
      ? { title: t(`result.${payment.status}.title`), description: t(`result.${payment.status}.description`) }
      : { title: statusMeta('payment', payment.status).label, description: t('result.updated') };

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
                <PriceBreakdown subtotal={order.data.productSubtotal} delivery={order.data.deliveryCharge} total={payment.amount} />
              ) : (
                <Text style={styles.amount}>{formatRs(payment.amount)}</Text>
              )}
            </Card>
            <Button
              label={t('shared.backToOrder')}
              onPress={() =>
                navigation.reset({
                  index: 1,
                  routes: [{ name: ORDERS_ROUTES.OrderHistory }, { name: ORDERS_ROUTES.OrderDetail, params: { orderId: payment.order_id } }],
                })
              }
            />
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    title: { ...typography.titleLg, color: colors.ink },
    description: { ...typography.body, color: colors.ink },
    amount: { ...typography.figureLg, color: colors.ink },
  });
}
