// Screen to choose a payment method for an order.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  PriceBreakdown,
  QueryState,
  ScreenScaffold,
  StickyActionBar,
} from '../../components';
import { ORDERS_ROUTES } from '../../constants/routes';
import { useOrderPaymentContext } from '../../orders';
import { PaymentMethodOptions } from '../components/PaymentMethodOptions';
import { useChangePaymentMethod, useInitiatePayment } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import {
  isGatewayPayment,
  GATEWAY_METHODS,
  type Payment,
  type PaymentMethod,
} from '../types/payments';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { errorMessage } from '../../../utils/errorMessage';

// A payment in one of these states is finished, so the order may be paid again.
const RETRYABLE: Payment['status'][] = ['failed', 'cancelled'];

/** Choose how to pay for an order that has no payment yet (checkout normally starts it; this is for an order whose payment
 * could not be started then). Shows the products and delivery lines (BR-09) and says who is paid (BR-11). */
export function PaymentMethodScreen({
  route,
  navigation,
}: OrdersScreenProps<'PaymentMethod'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const { orderId, change = false } = route.params;
  const userId = useAuthStore(state => state.user?.id);
  const [method, setMethod] = useState<PaymentMethod>('cod');
  const [failure, setFailure] = useState<string | null>(null);
  const query = useOrderPaymentContext(orderId);
  const initiate = useInitiatePayment();
  const switchMethod = useChangePaymentMethod();
  const context = query.data;
  const existingPayment = context?.existingPayment;
  // Only an open payment can be swapped; anything already paid keeps its method.
  const changing = change && (existingPayment?.status === 'pending' || existingPayment?.status === 'processing');

  useEffect(() => {
    // Already has a payment on record: do not let the buyer create a second one, show the existing one's status instead.
    // A payment that failed or was cancelled is over, so the buyer may start a new one (the database allows exactly that).
    if (existingPayment && !changing && !RETRYABLE.includes(existingPayment.status)) {
      const unfinishedGateway =
        isGatewayPayment(existingPayment) &&
        existingPayment.status === 'pending';
      navigation.replace(
        unfinishedGateway
          ? ORDERS_ROUTES.PaymentGateway
          : ORDERS_ROUTES.PaymentProcessing,
        { paymentId: existingPayment.id },
      );
    }
  }, [existingPayment, changing, navigation]);

  // Starts the payment with the chosen method.
  const onSubmit = async () => {
    if (!userId || !context) return;
    setFailure(null);
    try {
      const payment = await (changing ? switchMethod : initiate).mutateAsync({ orderId, method });
      // The gateway methods go on to the number or card; cash on delivery waits for the seller.
      navigation.replace(
        GATEWAY_METHODS.includes(method)
          ? ORDERS_ROUTES.PaymentGateway
          : ORDERS_ROUTES.PaymentProcessing,
        { paymentId: payment.id },
      );
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const seller = context?.sellerName ?? t('method.theSeller');
  const showOptions =
    context && (changing || !existingPayment || RETRYABLE.includes(existingPayment.status));
  return (
    <ScreenScaffold
      footer={
        showOptions ? (
          <StickyActionBar>
            <Button
              label={t(
                method === 'cod' ? (changing ? 'method.changeConfirm' : 'method.confirmCod') : 'method.continuePay',
              )}
              size="lg"
              loading={initiate.isPending || switchMethod.isPending}
              onPress={onSubmit}
            />
          </StickyActionBar>
        ) : undefined
      }
    >
      <QueryState query={query} failureTitle={t('method.loadFailed')}>
        {context && showOptions ? (
          <>
            {failure ? (
              <Banner tone="danger" title={t('method.startFailed')}>
                {failure}
              </Banner>
            ) : null}
            <Card style={styles.card}>
              <Text style={styles.heading} accessibilityRole="header">
                {t('method.heading')}
              </Text>
              <PriceBreakdown
                subtotal={context.productSubtotal}
                delivery={context.deliveryCharge}
                total={context.orderTotal}
                payTo={t('shared.payTo', { name: seller })}
              />
            </Card>
            <View>
              <PaymentMethodOptions
                value={method}
                onChange={setMethod}
                sellerName={context.sellerName ?? undefined}
                cashOnly={context.cashOnly}
              />
            </View>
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
    heading: { ...typography.title, color: colors.ink },
  });
}
