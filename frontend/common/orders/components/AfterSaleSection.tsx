// What can happen after the goods have left: a failed delivery, a return and a refund (plan O4).
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, ConfirmSheet, Sheet, useSnackbar } from '../../components';
import { useOrderAction } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import { useTheme, type Theme } from '../../../theme';
import type { OrderAction, OrderWithItems, RefundMethod } from '../types/orders';
import { formatWhen } from '../../../utils/dates';
import { errorMessage } from '../../../utils/errorMessage';
import { formatRs } from '../../../utils/money';

// The database holds the window too (request_return); this only decides whether to offer the button.
const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const REFUND_METHODS: RefundMethod[] = ['cash', 'bank_transfer', 'jazzcash', 'easypaisa'];

type Open = 'failed' | 'return' | 'approve' | 'refuse' | 'goods' | 'refund' | 'confirm' | null;

export interface AfterSaleSectionProps {
  order: Pick<OrderWithItems, 'id' | 'status' | 'delivered_at' | 'order_return' | 'refund' | 'admin_action_reason'>;
  isBuyer: boolean;
  isSeller: boolean;
  /** What the buyer paid the seller directly and has not had back; null when there is nothing to refund by hand (BR-11).
   * An online payment is refunded by the gateway. */
  paidToSeller: number | null;
  /** When the screen was opened: the return window is judged against it. */
  openedAt: number;
}

/** The return and refund cards of an order, with the buttons of whoever is looking. */
export function AfterSaleSection({ order, isBuyer, isSeller, paidToSeller, openedAt }: AfterSaleSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const snackbar = useSnackbar();
  const mutation = useOrderAction(order.id);
  const [open, setOpen] = useState<Open>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const refund = order.refund;
  const handedOver = order.status === 'delivered' || order.status === 'completed';
  // A request still unanswered when the order is disputed or settled has no answer left to give (decide_return).
  const returned = order.order_return?.status === 'requested' && !handedOver ? null : order.order_return;
  const canFail = isSeller && order.status === 'dispatched';
  const canAsk =
    isBuyer && handedOver && !returned && Boolean(order.delivered_at) && openedAt < Date.parse(order.delivered_at ?? '') + RETURN_WINDOW_MS;
  const canDecide = isSeller && returned?.status === 'requested';
  // The third case: an admin settled a dispute as returned and the seller has not yet said the goods are back.
  const settledAsReturned = order.status === 'returned' && Boolean(order.admin_action_reason) && returned?.status !== 'received';
  const goodsExpected = isSeller && (order.status === 'delivery_failed' || (handedOver && returned?.status === 'approved') || settledAsReturned);
  const refundOwed = !refund && paidToSeller !== null && (order.status === 'returned' || order.status === 'refunded');
  const canConfirm = isBuyer && refund && !refund.confirmed_at;

  // Sends one step. A sheet shows its own failure; the plain buttons of the other sheets use the banner.
  const send = async (action: OrderAction) => {
    await mutation.mutateAsync(action);
    snackbar.show(t(`afterSale.done.${action.kind}`));
  };
  const sendDirect = async (action: OrderAction) => {
    setOpen(null);
    setFailure(null);
    try {
      await send(action);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const confirmSheet = () => {
    switch (open) {
      case 'failed':
        return {
          title: t('afterSale.failedTitle'),
          message: t('afterSale.failedMessage'),
          confirmLabel: t('afterSale.deliveryFailed'),
          reason: { label: t('detail.reasonRequired'), optional: false },
          run: (reason: string) => mutation.mutateAsync({ kind: 'deliveryFailed', reason }).then(() => snackbar.show(t('afterSale.done.deliveryFailed'))),
        };
      case 'return':
        return {
          title: t('afterSale.returnTitle'),
          message: t('afterSale.returnMessage'),
          confirmLabel: t('afterSale.askReturn'),
          reason: { label: t('afterSale.returnReason'), optional: false },
          run: (reason: string) => send({ kind: 'return', reason }),
        };
      case 'approve':
        return {
          title: t('afterSale.approveTitle'),
          message: t('afterSale.approveMessage'),
          confirmLabel: t('afterSale.approve'),
          reason: undefined,
          run: () => send({ kind: 'decide', approve: true }),
        };
      case 'refuse':
        return {
          title: t('afterSale.refuseTitle'),
          message: t('afterSale.refuseMessage'),
          confirmLabel: t('afterSale.refuse'),
          reason: { label: t('detail.reasonWhy'), optional: false },
          run: (reason: string) => send({ kind: 'decide', approve: false, reason }),
        };
      case 'confirm':
        return {
          title: t('afterSale.confirmTitle'),
          message: t('afterSale.confirmMessage', { amount: formatRs(refund?.amount ?? 0) }),
          confirmLabel: t('afterSale.gotRefund'),
          reason: undefined,
          run: () => send({ kind: 'confirmRefund' }),
        };
      default:
        return null;
    }
  };
  const sheet = confirmSheet();

  if (!canFail && !canAsk && !returned && !refund && !goodsExpected && !refundOwed && !failure) return null;

  return (
    <>
      {failure ? (
        <Banner tone="danger" title={t('detail.actionFailed')}>
          {failure}
        </Banner>
      ) : null}

      {canFail ? <Button label={t('afterSale.deliveryFailed')} variant="secondary" onPress={() => setOpen('failed')} /> : null}
      {canAsk ? <Button label={t('afterSale.askReturn')} variant="secondary" onPress={() => setOpen('return')} /> : null}

      {returned || goodsExpected ? (
        <Card style={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {t('afterSale.returnCard')}
          </Text>
          {returned ? (
            <>
              <Text style={styles.body}>{t(`afterSale.status.${returned.status}`)}</Text>
              <Text style={styles.note}>{returned.reason}</Text>
              {returned.decision_reason ? <Text style={styles.note}>{returned.decision_reason}</Text> : null}
            </>
          ) : null}
          {canDecide ? (
            <>
              <Button label={t('afterSale.approve')} onPress={() => setOpen('approve')} />
              <Button label={t('afterSale.refuse')} variant="secondary" onPress={() => setOpen('refuse')} />
            </>
          ) : null}
          {goodsExpected ? <Button label={t('afterSale.goodsBack')} onPress={() => setOpen('goods')} /> : null}
        </Card>
      ) : null}

      {refund || refundOwed ? (
        <Card style={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {t('afterSale.refundCard')}
          </Text>
          {refund ? (
            <>
              <Text style={styles.body}>
                {t('afterSale.refundSent', { amount: formatRs(refund.amount), method: t(`afterSale.method.${refund.method}`), when: formatWhen(refund.sent_at) })}
              </Text>
              <Text style={styles.note}>
                {refund.confirmed_at ? t('afterSale.refundConfirmed', { when: formatWhen(refund.confirmed_at) }) : t('afterSale.refundWaiting')}
              </Text>
            </>
          ) : (
            <Text style={styles.body}>{t(isSeller ? 'afterSale.refundOwedSeller' : 'afterSale.refundOwedBuyer', { amount: formatRs(paidToSeller ?? 0) })}</Text>
          )}
          {isSeller && refundOwed ? <Button label={t('afterSale.recordRefund')} onPress={() => setOpen('refund')} /> : null}
          {canConfirm ? <Button label={t('afterSale.gotRefund')} onPress={() => setOpen('confirm')} /> : null}
        </Card>
      ) : null}

      {sheet ? (
        <ConfirmSheet
          visible
          onClose={() => setOpen(null)}
          title={sheet.title}
          message={sheet.message}
          confirmLabel={sheet.confirmLabel}
          keepLabel={t('detail.notYet')}
          reason={sheet.reason}
          onConfirm={reason => sheet.run(reason)}
        />
      ) : null}

      <Sheet visible={open === 'goods'} onClose={() => setOpen(null)} title={t('afterSale.goodsTitle')}>
        <View style={styles.choices}>
          <Text style={styles.body}>{t('afterSale.goodsMessage')}</Text>
          <Button label={t('afterSale.resellable')} size="lg" onPress={() => sendDirect({ kind: 'goodsReceived', resellable: true })} />
          <Button label={t('afterSale.damaged')} variant="secondary" onPress={() => sendDirect({ kind: 'goodsReceived', resellable: false })} />
          <Button label={t('detail.notYet')} variant="quiet" onPress={() => setOpen(null)} />
        </View>
      </Sheet>

      <Sheet visible={open === 'refund'} onClose={() => setOpen(null)} title={t('afterSale.refundTitle')}>
        <View style={styles.choices}>
          <Text style={styles.body}>{t('afterSale.refundMessage', { amount: formatRs(paidToSeller ?? 0) })}</Text>
          {REFUND_METHODS.map(method => (
            <Button
              key={method}
              label={t(`afterSale.method.${method}`)}
              variant="secondary"
              onPress={() => sendDirect({ kind: 'refund', amount: paidToSeller ?? 0, method })}
            />
          ))}
          <Button label={t('detail.notYet')} variant="quiet" onPress={() => setOpen(null)} />
        </View>
      </Sheet>
    </>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    title: { ...typography.title, color: colors.ink },
    body: { ...typography.body, color: colors.ink },
    note: { ...typography.caption, color: colors.ink2 },
    choices: { gap: space[2] },
  });
}
