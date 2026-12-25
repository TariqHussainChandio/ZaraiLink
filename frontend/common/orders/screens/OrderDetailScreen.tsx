// Order detail: items, totals, status history and the actions each side may take.
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Avatar,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  ListGroup,
  ListRow,
  OrderTimeline,
  PriceBreakdown,
  QueryState,
  Price,
  ScreenScaffold,
  StatusBadge,
  StickyActionBar,
  useSnackbar,
} from '../../components';
import { isGatewayPayment, usePaymentMethodName, useResolvePayment } from '../../payments';
import { ReviewCard } from '../../reviews';
import { APP_TABS, MESSAGING_ROUTES, ORDERS_ROUTES } from '../../constants/routes';
import { useOpenConversation } from '../../messaging';
import { useOrderDetail, useUpdateOrderStatus } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import { orderNextStep, type OrderViewer } from '../utils/orderCopy';
import { useAuthStore } from '../../../state/authStore';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../../theme';
import type { OrderStatus, OrderStatusHistoryEntry } from '../types/orders';
import { formatWhen } from '../../../utils/dates';
import { hapticSuccess } from '../../../utils/haptics';
import { errorMessage } from '../../../utils/errorMessage';
import { formatAmount, formatRs } from '../../../utils/money';
import { useUnitLabel } from '../../reference-data';

/** When each status was first reached, from the order's status history, in the app's date format. */
function reachedAt(history: OrderStatusHistoryEntry[]): Partial<Record<OrderStatus, string>> {
  const out: Partial<Record<OrderStatus, string>> = {};
  for (const entry of history) out[entry.to_status] ??= formatWhen(entry.created_at);
  return out;
}

// What the snackbar says once a status change has gone through is `detail.done.<status>` (the action's past tense).

/** The seller's next forward step for each status; its button is named for what it does (`detail.step.<from>`). One of
 * these is the seller's single primary action; the rest of what a seller can do is quiet. */
const SELLER_STEP: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: 'confirmed',
  confirmed: 'processing',
  processing: 'ready',
  ready: 'dispatched',
  dispatched: 'completed',
};

// Which action button is busy.
type Pending = 'reject' | 'cancel' | 'dispute' | 'dispatch' | 'paid' | 'notPaid';

// Untyped navigation/route: this screen is mounted inside two different stacks (the buyer/farmer/dealer Orders tab, and
// Admin's Home stack for platform-wide order oversight) with different param lists. The navigations below to PaymentMethod
// and WriteReview are only reachable when the viewer is the order's buyer, which an admin never is.
export function OrderDetailScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const unitLabel = useUnitLabel();
  const paymentMethodName = usePaymentMethodName();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { orderId } = route.params;
  const userId = useAuthStore(state => state.user?.id);
  const role = useAuthStore(state => state.role);
  const tabs = useAppTabNavigation();
  const snackbar = useSnackbar();
  const openConversation = useOpenConversation();

  const query = useOrderDetail(orderId);
  const { order, history = [], payment, review } = query.data ?? {};
  const statusMutation = useUpdateOrderStatus(orderId);
  const paymentMutation = useResolvePayment();
  const [pending, setPending] = useState<Pending | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isSeller = order?.seller_id === userId;
  const isBuyer = order?.buyer_id === userId;
  const viewer: OrderViewer = isBuyer ? 'buyer' : isSeller ? 'seller' : 'other';
  const buyerName = order?.buyer?.full_name || t('detail.theBuyer');
  const sellerName = order?.seller?.full_name || t('detail.theSeller');
  const otherName = isBuyer ? sellerName : buyerName;

  /** Moves the order to `to`. Rejects when the API refuses (a shortage at dispatch arrives with its message), so a
   * ConfirmSheet shows the failure inside itself and a direct button shows it in the banner. */
  const advance = async (to: OrderStatus) => {
    await statusMutation.mutateAsync(to);
    if (to === 'confirmed') hapticSuccess();
    snackbar.show(t(`detail.done.${to}`));
  };
  // Moves the order to a new status and shows any error.
  const advanceDirect = async (to: OrderStatus) => {
    setActionError(null);
    try {
      await advance(to);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  // Marks the payment as received or failed.
  const resolvePayment = async (action: 'received' | 'failed', reason: string) => {
    if (!payment) return;
    await paymentMutation.mutateAsync({ paymentId: payment.id, action, reason });
    snackbar.show(action === 'received' ? t('detail.paymentReceived') : t('detail.paymentNotReceived'));
  };

  // Opens a chat with the other party.
  const openChat = async () => {
    if (!userId || !order) return;
    setActionError(null);
    try {
      // A5: the conversation records the order it started from; the database refuses one between people who share none.
      const conversation = await openConversation.mutateAsync({
        otherUserId: isBuyer ? order.seller_id : order.buyer_id,
        context: { type: 'order', id: order.id },
      });
      // On top of the conversation list, so Back and the Messages tab reach it (MK-01).
      navigateInTab(tabs, APP_TABS.Messages, MESSAGING_ROUTES.Chat, { conversationId: conversation.id, otherUserName: otherName });
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  // A payment through the gateway (JazzCash, Easypaisa, card) is settled by the gateway, not by the seller, and the seller
  // accepts the order only once it is paid ("seller accepts first").
  const gatewayPayment = payment !== undefined && payment !== null && isGatewayPayment(payment);
  const awaitingPayment = isSeller && order?.status === 'pending' && gatewayPayment && payment?.status !== 'successful';
  const step = isSeller && order && !awaitingPayment ? SELLER_STEP[order.status] : undefined;
  const orderOpen = order !== undefined && ['pending', 'confirmed'].includes(order.status);
  // The buyer pays when there is no payment yet, or the last one failed or was cancelled (a new one is allowed).
  const canPay = isBuyer && orderOpen && (!payment || ['failed', 'cancelled'].includes(payment.status));
  const unfinishedGateway = isBuyer && orderOpen && gatewayPayment && payment?.status === 'pending';
  const waitingGateway = isBuyer && orderOpen && gatewayPayment && payment?.status === 'processing';
  const canReview = isBuyer && !review && order?.status === 'completed';
  const paymentPending = payment !== undefined && payment !== null && ['pending', 'processing'].includes(payment.status);

  // The single primary action of this viewer at this status; it goes in the sticky bar (MK-12).
  let primary: { label: string; busy?: boolean; onPress: () => void } | null = null;
  if (order && step) {
    primary = {
      label: t(`detail.step.${order.status}`),
      busy: statusMutation.isPending,
      onPress: () => (step === 'dispatched' ? setPending('dispatch') : advanceDirect(step)),
    };
  } else if (order && payment && unfinishedGateway) {
    primary = { label: t('detail.payNow'), onPress: () => navigation.navigate(ORDERS_ROUTES.PaymentGateway, { paymentId: payment.id }) };
  } else if (order && payment && waitingGateway) {
    primary = { label: t('detail.viewPayment'), onPress: () => navigation.navigate(ORDERS_ROUTES.PaymentProcessing, { paymentId: payment.id }) };
  } else if (order && canPay) {
    primary = { label: t('detail.choosePay'), onPress: () => navigation.navigate(ORDERS_ROUTES.PaymentMethod, { orderId: order.id }) };
  } else if (order && canReview) {
    primary = {
      label: t('detail.writeReview'),
      onPress: () =>
        navigation.navigate(ORDERS_ROUTES.WriteReview, {
          orderId: order.id,
          listingId: order.order_items[0]?.listing_id ?? null,
          sellerId: order.seller_id,
        }),
    };
  }

  const canReject = isSeller && order?.status === 'pending';
  // A seller may cancel only once they have confirmed; before that, Reject says what they mean (MK-06).
  const canCancel = order !== undefined && ((isBuyer && ['pending', 'confirmed'].includes(order.status)) || (isSeller && order.status === 'confirmed'));
  const canDispute = isBuyer && order?.status === 'completed';
  const dealer = role === 'dealer';

  // One sheet for every irreversible act; what it says and does depends on which one was opened.
  const sheet = (() => {
    if (!pending || !order) return null;
    switch (pending) {
      case 'reject':
        return { title: t('detail.rejectTitle'), message: t('detail.rejectMessage', { name: buyerName }), confirmLabel: t('detail.rejectOrder'), keepLabel: t('detail.keepOrder'), destructive: true, run: () => advance('rejected') };
      case 'cancel':
        return { title: t('detail.cancelTitle'), message: t('detail.cancelMessage', { name: otherName }), confirmLabel: t('detail.cancelOrder'), keepLabel: t('detail.keepOrder'), destructive: true, run: () => advance('cancelled') };
      case 'dispute':
        return { title: t('detail.disputeTitle'), message: t('detail.disputeMessage'), confirmLabel: t('detail.openDispute'), keepLabel: t('detail.keepCompleted'), destructive: true, run: () => advance('disputed') };
      case 'dispatch':
        return {
          title: t('detail.dispatchTitle'),
          message: t(dealer ? 'detail.dispatchMessageDealer' : 'detail.dispatchMessage', { name: buyerName }),
          confirmLabel: t('detail.dispatchOrder'),
          keepLabel: t('detail.notYet'),
          destructive: false,
          run: () => advance('dispatched'),
        };
      case 'paid':
        return {
          title: t('detail.paidTitle'),
          message: t('detail.paidMessage', { name: buyerName, amount: formatRs(payment?.amount ?? 0) }),
          confirmLabel: t('detail.markPaid'),
          keepLabel: t('detail.notYet'),
          destructive: false,
          run: () => resolvePayment('received', ''),
        };
      case 'notPaid':
        return {
          title: t('detail.notPaidTitle'),
          message: t('detail.notPaidMessage', { name: buyerName, amount: formatRs(payment?.amount ?? 0) }),
          confirmLabel: t('detail.markNotReceived'),
          keepLabel: t('detail.goBack'),
          destructive: true,
          // The payments API accepts a reason for this one, so it is asked for (optional).
          reason: { label: t('detail.reason'), optional: true, helper: t('detail.reasonHelper') },
          run: (reason: string) => resolvePayment('failed', reason),
        };
    }
  })();

  return (
    <>
      <ScreenScaffold
        onRefresh={() => query.refetch()}
        refreshing={query.isRefetching}
        footer={
          primary ? (
            <StickyActionBar>
              <Button label={primary.label} size="lg" loading={primary.busy} onPress={primary.onPress} />
            </StickyActionBar>
          ) : undefined
        }
      >
        <QueryState query={query} failureTitle={t('detail.loadFailed')}>
          {order ? (
            <>
              {actionError ? (
                <Banner tone="danger" title={t('detail.actionFailed')}>
                  {actionError}
                </Banner>
              ) : null}

              {awaitingPayment ? <Banner tone="info" title={t('detail.awaitingPaymentTitle')}>{t('detail.awaitingPayment', { name: buyerName })}</Banner> : null}

              <View style={styles.summary}>
                <StatusBadge kind="order" status={order.status} />
                <Text style={styles.next}>{orderNextStep(t, order.status, viewer, { buyer: buyerName, seller: sellerName }, dealer)}</Text>
                <Price amount={order.total} unit={t('detail.totalIncluded')} size="xl" />
              </View>

              <Card style={styles.card}>
                <Text style={styles.cardTitle} accessibilityRole="header">
                  {t('detail.whatOrdered')}
                </Text>
                {order.order_items.map(item => (
                  <View key={item.id} style={styles.itemRow} accessible accessibilityLabel={`${item.quantity} ${unitLabel(item.listing?.unit)} ${item.listing?.title ?? t('shared.listingRemoved')}, ${formatRs(item.unit_price * item.quantity)}`}>
                    <Text style={styles.itemLabel}>{`${formatAmount(item.quantity)} ${unitLabel(item.listing?.unit)} × ${item.listing?.title ?? t('shared.listingRemoved')}`}</Text>
                    <Text style={styles.itemPrice}>{formatRs(item.unit_price * item.quantity)}</Text>
                  </View>
                ))}
                <PriceBreakdown
                  subtotal={order.product_subtotal}
                  delivery={order.delivery_charge}
                  total={order.total}
                  payTo={
                    isBuyer
                      ? t('checkout.payTo', { name: sellerName })
                      : isSeller
                        ? t('detail.buyerPaysYou', { name: buyerName })
                        : undefined
                  }
                />
              </Card>

              {payment ? (
                <Card style={styles.card}>
                  <View style={styles.paymentRow}>
                    <Text style={styles.cardTitle} accessibilityRole="header">
                      {paymentMethodName(payment.method)}
                    </Text>
                    <StatusBadge kind="payment" status={payment.status} />
                  </View>
                  {isSeller && paymentPending && !gatewayPayment ? (
                    <View style={styles.paymentActions}>
                      <Button label={t('detail.markReceived')} variant="secondary" onPress={() => setPending('paid')} />
                      <Button label={t('detail.notReceived')} variant="quiet" onPress={() => setPending('notPaid')} />
                    </View>
                  ) : null}
                </Card>
              ) : null}

              <Card style={styles.card}>
                <Text style={styles.cardTitle} accessibilityRole="header">
                  {t('detail.progress')}
                </Text>
                <OrderTimeline status={order.status} reachedAt={reachedAt(history)} />
              </Card>

              {isBuyer || isSeller ? (
                <ListGroup>
                  <ListRow
                    title={otherName}
                    meta={isBuyer ? t('detail.sellerTap') : t('detail.buyerTap')}
                    leading={<Avatar name={otherName} size={theme.size.avatarMd} />}
                    onPress={openChat}
                    accessibilityLabel={t(isBuyer ? 'detail.messageSeller' : 'detail.messageBuyer', { name: otherName })}
                  />
                </ListGroup>
              ) : (
                <ListGroup>
                  <ListRow title={buyerName} meta={t('shared.buyer')} leading={<Avatar name={buyerName} size={theme.size.avatarMd} />} />
                  <ListRow title={sellerName} meta={t('shared.seller')} leading={<Avatar name={sellerName} size={theme.size.avatarMd} />} />
                </ListGroup>
              )}

              {review ? <ReviewCard review={review} /> : null}

              {canReject || canCancel || canDispute ? (
                <View style={styles.quiet}>
                  {canReject ? <Button label={t('detail.rejectOrder')} variant="quiet" onPress={() => setPending('reject')} /> : null}
                  {canCancel ? <Button label={t('detail.cancelOrder')} variant="quiet" onPress={() => setPending('cancel')} /> : null}
                  {canDispute ? <Button label={t('detail.disputeOrder')} variant="quiet" onPress={() => setPending('dispute')} /> : null}
                </View>
              ) : null}
            </>
          ) : null}
        </QueryState>
      </ScreenScaffold>
      {sheet ? (
        <ConfirmSheet
          visible
          onClose={() => setPending(null)}
          title={sheet.title}
          message={sheet.message}
          confirmLabel={sheet.confirmLabel}
          keepLabel={sheet.keepLabel}
          destructive={sheet.destructive}
          reason={'reason' in sheet ? sheet.reason : undefined}
          onConfirm={reason => sheet.run(reason)}
        />
      ) : null}
    </>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    summary: { gap: space[3], alignItems: 'flex-start' },
    next: { ...typography.bodyLg, color: colors.ink },
    card: { gap: space[3] },
    cardTitle: { ...typography.title, color: colors.ink },
    itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
    itemLabel: { ...typography.body, flex: 1, color: colors.ink },
    itemPrice: { ...typography.figure, color: colors.ink },
    paymentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3] },
    paymentActions: { gap: space[2] },
    quiet: { gap: space[1] },
  });
}
