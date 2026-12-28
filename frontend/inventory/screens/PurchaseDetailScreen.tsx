// Inventory: purchase detail with its lines and receive or cancel actions.
import { CircleX, PackageCheck, PackageX, Pencil, Undo2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Banner, Button, Card, ListGroup, ScreenState, StatusBadge, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatDate, formatMoney, formatQuantity } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { Section } from '../components/Section';
import { useClosePurchase } from '../hooks/buying';
import { inventoryErrorMessage } from '../hooks/errors';
import { useCancelPurchase, usePurchase, useSuppliers } from '../hooks/inventory';
import { useLookups } from '../hooks/lookups';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// Which confirm sheet is open, if any.
type Confirming = 'close' | 'cancel' | null;

/** One purchase: its lines; a draft can be edited, received or cancelled; goods can arrive in parts and go back to the
 * supplier. A received purchase cannot be received or edited again: the server refuses it (409). */
export function PurchaseDetailScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.PurchaseDetail>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { purchaseId } = route.params;
  const result = usePurchase(purchaseId);
  const { data: purchase, refetch, isRefetching } = result;
  const suppliers = useSuppliers();
  const { productById, locationById } = useLookups();
  const close = useClosePurchase();
  const cancel = useCancelPurchase();
  const toast = useToast();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);

  if (!purchase) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('purchaseDetail.error')} />
      </View>
    );
  }

  const supplier = purchase.supplier_id ? suppliers.data?.find(item => item.id === purchase.supplier_id) : undefined;
  const items = purchase.items ?? [];
  const total = items.reduce((sum, item) => sum + (item.unit_cost ?? 0) * item.quantity, 0);
  const costed = items.some(item => item.unit_cost != null);

  // Ends a part-received purchase with what arrived.
  const onCloseRest = async () => {
    setActionError(null);
    try {
      await close.mutateAsync(purchaseId);
      toast.success(t('buying.closed'));
    } catch (err) {
      setActionError(inventoryErrorMessage(err));
      refetch();
    }
    setConfirming(null);
  };

  // Cancels the draft purchase.
  const onCancel = async () => {
    setActionError(null);
    try {
      await cancel.mutateAsync(purchaseId);
      toast.success(t('purchaseDetail.cancelled'));
    } catch (err) {
      setActionError(inventoryErrorMessage(err));
      refetch();
    }
    setConfirming(null);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
    >
      <Card style={styles.actions}>
        <View style={styles.row}>
          <Text style={[styles.body, styles.grow, theme.typography.titleLg]}>{purchase.reference || t('shared.purchase')}</Text>
          <StatusBadge kind="purchase" status={purchase.status} />
        </View>
        <Text style={styles.caption}>
          {[
            supplier?.name ?? t(purchase.supplier_id ? 'purchaseForm.supplier' : 'purchaseForm.noSupplier'),
            t('purchaseDetail.bought', { date: formatDate(purchase.purchased_on) }),
            purchase.received_at ? t('purchaseDetail.received', { date: formatDate(purchase.received_at) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {purchase.notes ? <Text style={styles.body}>{purchase.notes}</Text> : null}
        {costed ? <Text style={styles.figure}>{t('purchaseDetail.total', { amount: formatMoney(total) })}</Text> : null}
      </Card>

      <Section title={t('purchaseDetail.lines')}>
        <ListGroup>
          {items.map(item => {
            const product = productById.get(item.product_id);
            const arrived =
              purchase.status === 'part_received'
                ? t('buying.arrived', {
                    received: formatQuantity(item.quantity_received ?? 0, product?.unit),
                    ordered: formatQuantity(item.quantity, product?.unit),
                  })
                : null;
            // Where it was ordered to; a receipt may put the goods elsewhere, so it is named only before one.
            const place = purchase.status === 'draft' ? locationById.get(item.location_id)?.name : null;
            return (
              <SpokenRow
                key={item.id}
                label={[
                  arrived,
                  product?.name ?? t('shared.product'),
                  formatQuantity(item.quantity, product?.unit),
                  place,
                  item.unit_cost != null ? t('purchaseDetail.each', { price: formatMoney(item.unit_cost) }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                title={product?.name ?? t('shared.product')}
                meta={[
                  arrived,
                  place,
                  item.unit_cost != null ? t('purchaseDetail.each', { price: formatMoney(item.unit_cost) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={<Text style={styles.figure}>{formatQuantity(item.quantity, product?.unit)}</Text>}
              />
            );
          })}
        </ListGroup>
        {(purchase.returned ?? []).map(gone => (
          <Text key={gone.product_id} style={styles.caption}>
            {t('buying.returned', {
              quantity: `${formatQuantity(gone.quantity, productById.get(gone.product_id)?.unit)} ${productById.get(gone.product_id)?.name ?? ''}`.trim(),
            })}
          </Text>
        ))}
      </Section>

      {actionError ? (
        <Banner tone="danger" title={t('purchaseDetail.notChanged')}>
          {actionError}
        </Banner>
      ) : null}

      {purchase.status === 'draft' ? (
        <View style={styles.actions}>
          <Button
            label={t('purchaseDetail.receive')}
            icon={PackageCheck}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.ReceivePurchase, { purchaseId })}
          />
          <Button
            label={t('purchaseDetail.edit')}
            icon={Pencil}
            variant="secondary"
            onPress={() => navigation.navigate(INVENTORY_ROUTES.PurchaseForm, { purchaseId })}
          />
          <Button label={t('purchaseDetail.cancel')} icon={CircleX} variant="danger" onPress={() => setConfirming('cancel')} />
        </View>
      ) : purchase.status === 'cancelled' ? (
        <Text style={styles.caption}>{t('purchaseDetail.cancelledNote')}</Text>
      ) : (
        <View style={styles.actions}>
          <Text style={styles.caption}>
            {t(purchase.status === 'received' ? 'purchaseDetail.receivedNote' : 'buying.partNote')}
          </Text>
          {purchase.status === 'part_received' ? (
            <>
              <Button
                label={t('buying.receiveRest')}
                icon={PackageCheck}
                onPress={() => navigation.navigate(INVENTORY_ROUTES.ReceivePurchase, { purchaseId })}
              />
              <Button label={t('buying.close')} icon={PackageX} variant="secondary" onPress={() => setConfirming('close')} />
            </>
          ) : null}
          <Button
            label={t('buying.sendBack')}
            icon={Undo2}
            variant="secondary"
            onPress={() => navigation.navigate(INVENTORY_ROUTES.ReturnGoods, { purchaseId })}
          />
        </View>
      )}

      <ConfirmSheet
        visible={confirming === 'close'}
        title={t('buying.closeTitle')}
        message={t('buying.closeBody')}
        confirmLabel={t('buying.close')}
        confirmIcon={PackageX}
        loading={close.isPending}
        onConfirm={onCloseRest}
        onClose={() => setConfirming(null)}
      />
      <ConfirmSheet
        visible={confirming === 'cancel'}
        title={t('purchaseDetail.cancelTitle')}
        message={t('purchaseDetail.cancelMessage')}
        confirmLabel={t('purchaseDetail.cancel')}
        confirmIcon={CircleX}
        cancelLabel={t('purchaseDetail.keep')}
        destructive
        loading={cancel.isPending}
        onConfirm={onCancel}
        onClose={() => setConfirming(null)}
      />
    </ScrollView>
  );
}
