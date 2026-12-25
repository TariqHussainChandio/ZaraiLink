// Screen shown while a payment waits for confirmation.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo } from 'react';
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
import { useCheckGatewayPayment, usePayment } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { usePaymentMethodName } from '../methods';
import { useTheme, type Theme } from '../../../theme';
import { isGatewayPayment, type Payment } from '../types/payments';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { formatRs } from '../../../utils/money';

const TERMINAL_STATUSES: Payment['status'][] = [
  'successful',
  'failed',
  'cancelled',
  'refunded',
];

/** What happens next, in words, for the method that was chosen (an i18n key). Cash is handed over on delivery and the
 * seller records it then; nothing here waits on money in a ZaraiLink account, because there is none (BR-11). */
function nextStep(
  payment: Payment,
):
  | 'processing.codNext'
  | 'processing.gatewayNext'
  | 'processing.gatewayPending' {
  if (!isGatewayPayment(payment)) return 'processing.codNext';
  return payment.status === 'pending'
    ? 'processing.gatewayPending'
    : 'processing.gatewayNext';
}

/** Where a started payment waits for the seller to record it. A failed load shows a Banner with "Try again" instead of
 * spinning forever, and "Back to order" is always on screen (this screen has no Back arrow). */
export function PaymentProcessingScreen({
  route,
  navigation,
}: OrdersScreenProps<'PaymentProcessing'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const paymentMethodName = usePaymentMethodName();
  const { paymentId } = route.params;
  // A gateway payment that has not been answered is asked about again every few seconds.
  const query = usePayment(paymentId, true);
  const check = useCheckGatewayPayment();
  const payment = query.data;
  const order = useOrderPaymentContext(payment?.order_id ?? '');
  const { refetch } = query;
  const gateway = payment !== undefined && isGatewayPayment(payment);

  // The seller decides a payment, so leaving the waiting screen is driven by the status the server reports.
  useEffect(() => {
    if (payment && TERMINAL_STATUSES.includes(payment.status)) {
      navigation.replace(ORDERS_ROUTES.PaymentResult, { paymentId });
    }
  }, [payment, paymentId, navigation]);

  // Coming back to this screen re-checks the status.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Goes back to the order detail.
  const backToOrder = () => {
    if (!payment) return;
    navigation.reset({
      index: 1,
      routes: [
        { name: ORDERS_ROUTES.OrderHistory },
        {
          name: ORDERS_ROUTES.OrderDetail,
          params: { orderId: payment.order_id },
        },
      ],
    });
  };

  return (
    <ScreenScaffold>
      <QueryState query={query} failureTitle={t('processing.loadFailed')}>
        {payment ? (
          <>
            <Card style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.method}>
                  {paymentMethodName(payment.method)}
                </Text>
                <StatusBadge kind="payment" status={payment.status} />
              </View>
              {order.data ? (
                <PriceBreakdown
                  subtotal={order.data.productSubtotal}
                  delivery={order.data.deliveryCharge}
                  total={payment.amount}
                  payTo={
                    order.data.sellerName
                      ? t('shared.payTo', { name: order.data.sellerName })
                      : undefined
                  }
                />
              ) : (
                <Text style={styles.amount}>{formatRs(payment.amount)}</Text>
              )}
            </Card>
            <Text style={styles.next}>
              {t(nextStep(payment), {
                method: paymentMethodName(payment.method),
              })}
            </Text>
            {gateway && payment.status === 'pending' ? (
              <Button
                label={t('processing.continuePay')}
                onPress={() =>
                  navigation.replace(ORDERS_ROUTES.PaymentGateway, {
                    paymentId,
                  })
                }
              />
            ) : null}
            <Button
              label={t('shared.backToOrder')}
              variant={
                gateway && payment.status === 'pending'
                  ? 'secondary'
                  : 'primary'
              }
              onPress={backToOrder}
            />
            <Button
              label={t('processing.checkAgain')}
              variant="secondary"
              loading={query.isFetching || check.isPending}
              onPress={() =>
                gateway && payment.status === 'processing'
                  ? check.mutate(paymentId)
                  : refetch()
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
    head: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: space[3],
    },
    method: { ...typography.title, color: colors.ink },
    amount: { ...typography.figureLg, color: colors.ink },
    next: { ...typography.body, color: colors.ink },
  });
}
