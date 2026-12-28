// Admin: one order's details, with actions to settle a dispute or cancel the order.
import { Ban, Gavel } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  ChipRow,
  OrderTimeline,
  PriceBreakdown,
  ScreenState,
  Sheet,
  StatusBadge,
  TextField,
  useToast,
} from '../../common/components';
import { AfterSaleSection, DeliveryCard } from '../../common/orders';
import { statusMeta } from '../../common/constants/status';
import type { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { formatRs } from '../../utils/money';
import { useUnitLabel } from '../../common/reference-data';
import {
  useAdminOrder,
  useCancelOrderAsAdmin,
  useResolveDispute,
} from '../hooks/admin';
import type { DisputeOutcome, OrderStatusHistoryEntry } from '../types/orders';
import { useAdminText } from '../i18n/translations';

const WHEN = new Intl.DateTimeFormat('en-PK', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

// The database lets an admin cancel only an order that has not left the seller (guard_orders_update; SRDS §14).
const CANCELLABLE = ['awaiting_payment', 'pending', 'confirmed', 'processing', 'ready'];
const MAX_REASON = 500;

// From a dispute the status graph allows exactly these three outcomes (guard_orders_update). BR-11: the platform holds no
// money, so "refunded" records the decision; the seller pays any refund to the buyer off the platform. Each outcome's
// label, explanation and done message are keys under orderDetail.outcome.<value>; the refund's label is worded like the
// order's status afterwards ("Settled for buyer", frontend/common/constants/status.ts).
const DISPUTE_OUTCOMES: DisputeOutcome[] = ['refunded', 'returned', 'completed'];

type Status = OrderStatusHistoryEntry['to_status'];

/** When each status was first reached, from the order's status history. */
function reachedAt(
  history: OrderStatusHistoryEntry[],
): Partial<Record<Status, string>> {
  const out: Partial<Record<Status, string>> = {};
  for (const entry of history)
    out[entry.to_status] ??= WHEN.format(new Date(entry.created_at));
  return out;
}

/**
 * One order as the admin sees it (SRDS §14): what was bought, by whom, its timeline and payment, and the admin's
 * cancellation with a reason both parties read, and the settlement of a dispute. Both are audited by the API as "Order
 * Administrative Action" (BR-15); a refusal (the order moved on) shows in the banner.
 */
export function AdminOrderDetailScreen({
  route,
}: AdminScreenProps<typeof ADMIN_HOME_ROUTES.OrderDetail>) {
  const { orderId } = route.params;
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const unitLabel = useUnitLabel();
  const query = useAdminOrder(orderId);
  const cancel = useCancelOrderAsAdmin();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const resolve = useResolveDispute();
  const [resolving, setResolving] = useState(false);
  const [outcome, setOutcome] = useState<DisputeOutcome>('refunded');
  // The settlement's own reason, apart from the cancellation's: both parties read it on the order (admin_action_reason).
  const [settleReason, setSettleReason] = useState('');
  const [settleReasonError, setSettleReasonError] = useState<
    string | undefined
  >();
  const toast = useToast();

  if (!query.data) {
    return (
      <ScreenState
        query={query}
        errorTitle={t('orderDetail.failed')}
        empty={{
          title: t('orderDetail.notFound'),
          description: t('orderDetail.notFoundHint'),
        }}
      />
    );
  }

  const { order, history, payment } = query.data;
  const canCancel = CANCELLABLE.includes(order.status);
  const isDisputed = order.status === 'disputed';
  const outcomeOptions = DISPUTE_OUTCOMES.map(value => ({ value, label: t(`orderDetail.outcome.${value}.label`) }));
  const outcomeText = (part: 'label' | 'explain' | 'done') => t(`orderDetail.outcome.${outcome}.${part}`);

  // Settles the dispute with the chosen outcome and reason (audited, BR-15).
  const confirmResolve = async () => {
    const trimmed = settleReason.trim();
    if (!trimmed) {
      setSettleReasonError(t('orderDetail.settleReasonRequired'));
      return;
    }
    if (trimmed.length > MAX_REASON) {
      setSettleReasonError(t('orderDetail.reasonTooLong', { count: MAX_REASON }));
      return;
    }
    setResolving(false);
    setFailure(null);
    try {
      await resolve.mutateAsync({ orderId, outcome, reason: trimmed });
      toast.success(outcomeText('done'));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  // Cancels the order with the admin's reason (audited, BR-15).
  const confirmCancel = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError(t('orderDetail.cancelReasonRequired'));
      return;
    }
    if (trimmed.length > MAX_REASON) {
      setReasonError(t('orderDetail.reasonTooLong', { count: MAX_REASON }));
      return;
    }
    setCancelling(false);
    setFailure(null);
    try {
      await cancel.mutateAsync({ orderId, reason: trimmed });
      toast.success(t('orderDetail.cancelled'));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        <Text style={styles.total}>{formatRs(order.total)}</Text>
        <StatusBadge kind="order" status={order.status} />
      </View>

      {order.admin_action_reason ? (
        <Banner tone="warning" title={t('orderDetail.adminReason')}>
          {order.admin_action_reason}
        </Banner>
      ) : null}
      {order.status_reason ? (
        <Banner tone="info" title={t('orderDetail.participantReason')}>
          {order.status_reason}
        </Banner>
      ) : null}
      {failure ? <Banner tone="danger">{failure}</Banner> : null}

      {payment ? (
        <Card>
          <View style={styles.headerRow}>
            <Text style={styles.sectionTitle}>{t('orderDetail.payment')}</Text>
            <StatusBadge kind="payment" status={payment.status} />
          </View>
        </Card>
      ) : null}

      <Card>
        <OrderTimeline status={order.status} reachedAt={reachedAt(history)} />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>{t('orderDetail.items')}</Text>
        {(order.order_items ?? []).map(item => (
          <View key={item.id} style={styles.itemRow}>
            <Text style={styles.itemLabel} numberOfLines={1}>
              {t('orderDetail.itemLine', {
                quantity: item.quantity,
                unit: unitLabel(item.unit ?? item.listing?.unit),
                title: item.title ?? item.listing?.title ?? t('orderDetail.listingRemoved'),
              })}
            </Text>
            <Text style={styles.itemPrice}>
              {formatRs(item.unit_price * item.quantity)}
            </Text>
          </View>
        ))}
        <PriceBreakdown
          subtotal={order.product_subtotal}
          delivery={order.delivery_charge}
          total={order.total}
        />
      </Card>

      <DeliveryCard order={order} />

      {/* Returns and refunds, read only: the two parties take those steps. */}
      <AfterSaleSection order={order} isBuyer={false} isSeller={false} paidToSeller={null} openedAt={0} />

      <Card>
        <Text style={styles.sectionTitle}>{t('orderDetail.buyer')}</Text>
        <Text style={styles.body}>{order.buyer?.full_name || t('orderDetail.unknown')}</Text>
        <Text style={[styles.sectionTitle, styles.spaced]}>{t('orderDetail.seller')}</Text>
        <Text style={styles.body}>{order.seller?.full_name || t('orderDetail.unknown')}</Text>
      </Card>

      {history.length > 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>{t('orderDetail.history')}</Text>
          {history.map(entry => (
            <View key={entry.id} style={styles.itemRow}>
              <Text style={styles.historyLabel}>
                {entry.from_status
                  ? t('orderDetail.historyStep', {
                      from: statusMeta('order', entry.from_status).label,
                      to: statusMeta('order', entry.to_status).label,
                    })
                  : statusMeta('order', entry.to_status).label}
              </Text>
              <Text style={styles.meta}>
                {WHEN.format(new Date(entry.created_at))}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {canCancel ? (
        <Button
          label={t('orderDetail.cancelOrder')}
          icon={Ban}
          variant="danger"
          loading={cancel.isPending}
          onPress={() => {
            setReason('');
            setReasonError(undefined);
            setCancelling(true);
          }}
        />
      ) : null}

      {isDisputed ? (
        <Button
          label={t('orderDetail.settleDispute')}
          icon={Gavel}
          loading={resolve.isPending}
          onPress={() => {
            setOutcome('refunded');
            setSettleReason('');
            setSettleReasonError(undefined);
            setResolving(true);
          }}
        />
      ) : null}

      <Sheet
        visible={resolving}
        onClose={() => setResolving(false)}
        title={t('orderDetail.settleTitle')}
      >
        <View style={styles.sheet}>
          <ChipRow
            options={outcomeOptions}
            value={outcome}
            onChange={setOutcome}
          />
          <Text style={styles.body}>{outcomeText('explain')}</Text>
          <TextField
            label={t('orderDetail.reason')}
            helper={t('orderDetail.reasonHelper')}
            value={settleReason}
            onChangeText={text => {
              setSettleReason(text);
              setSettleReasonError(undefined);
            }}
            error={settleReasonError}
            maxLength={MAX_REASON}
            multiline
          />
          <Button
            label={outcomeText('label')}
            icon={Gavel}
            onPress={confirmResolve}
          />
          <Button
            label={t('orderDetail.notNow')}
            variant="secondary"
            onPress={() => setResolving(false)}
          />
        </View>
      </Sheet>

      <Sheet
        visible={cancelling}
        onClose={() => setCancelling(false)}
        title={t('orderDetail.cancelTitle')}
      >
        <View style={styles.sheet}>
          <TextField
            label={t('orderDetail.reason')}
            helper={t('orderDetail.reasonHelper')}
            value={reason}
            onChangeText={text => {
              setReason(text);
              setReasonError(undefined);
            }}
            error={reasonError}
            maxLength={MAX_REASON}
            multiline
          />
          <Button
            label={t('orderDetail.cancelOrder')}
            icon={Ban}
            variant="danger"
            onPress={confirmCancel}
          />
          <Button
            label={t('orderDetail.keepOrder')}
            variant="secondary"
            onPress={() => setCancelling(false)}
          />
        </View>
      </Sheet>
    </ScrollView>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography, fontWeight }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.ground },
    content: { padding: space[4], gap: space[3] },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    total: { ...typography.headline, color: colors.ink },
    sectionTitle: {
      ...typography.caption,
      fontWeight: fontWeight.semibold,
      color: colors.ink2,
      marginBottom: space[1],
    },
    spaced: { marginTop: space[3] },
    body: { ...typography.body, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink2 },
    itemRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: space[1],
    },
    itemLabel: {
      ...typography.body,
      flex: 1,
      marginRight: space[2],
      color: colors.ink,
    },
    itemPrice: { ...typography.figure, color: colors.ink2 },
    historyLabel: {
      ...typography.caption,
      flex: 1,
      marginRight: space[2],
      color: colors.ink,
    },
    sheet: { gap: space[3] },
  });
}
