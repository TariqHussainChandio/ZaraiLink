// Inventory: purchase detail with its lines and receive or cancel actions.
import { CircleX, PackageCheck, Pencil } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Banner, Button, Card, ListGroup, ScreenState, StatusBadge, useToast } from '../../common/components';
import { hapticSuccess } from '../../utils/haptics';
import { useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatDate, formatMoney, formatQuantity } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { Section } from '../components/Section';
import { inventoryErrorMessage } from '../hooks/errors';
import { useCancelPurchase, usePurchase, useReceivePurchase, useSuppliers } from '../hooks/inventory';
import { useLookups } from '../hooks/lookups';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// Which confirm sheet is open, if any.
type Confirming = 'receive' | 'cancel' | null;

/** One purchase: its lines, and for a draft, editing it, receiving it into stock (once) or cancelling it. A received or
 * cancelled purchase is final: the server refuses a second receive or an edit (409), and the screen says so. */
export function PurchaseDetailScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.PurchaseDetail>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { purchaseId } = route.params;
  const result = usePurchase(purchaseId);
  const { data: purchase, refetch, isRefetching } = result;
  const suppliers = useSuppliers();
  const { productById, locationById } = useLookups();
  const receive = useReceivePurchase();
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

  // Receives the purchase, adding its lines to stock.
  const onReceive = async () => {
    setActionError(null);
    try {
      await receive.mutateAsync(purchaseId);
      hapticSuccess();
      toast.success(t('purchaseDetail.receivedToast'));
    } catch (err) {
      setActionError(inventoryErrorMessage(err));
      // A refusal means the copy on screen is old (received or cancelled elsewhere): show what it is now.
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
            return (
              <SpokenRow
                key={item.id}
                label={[
                  product?.name ?? t('shared.product'),
                  formatQuantity(item.quantity, product?.unit),
                  locationById.get(item.location_id)?.name,
                  item.unit_cost != null ? t('purchaseDetail.each', { price: formatMoney(item.unit_cost) }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                title={product?.name ?? t('shared.product')}
                meta={[
                  locationById.get(item.location_id)?.name,
                  item.unit_cost != null ? t('purchaseDetail.each', { price: formatMoney(item.unit_cost) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={<Text style={styles.figure}>{formatQuantity(item.quantity, product?.unit)}</Text>}
              />
            );
          })}
        </ListGroup>
      </Section>

      {actionError ? (
        <Banner tone="danger" title={t('purchaseDetail.notChanged')}>
          {actionError}
        </Banner>
      ) : null}

      {purchase.status === 'draft' ? (
        <View style={styles.actions}>
          <Button label={t('purchaseDetail.receive')} icon={PackageCheck} onPress={() => setConfirming('receive')} />
          <Button
            label={t('purchaseDetail.edit')}
            icon={Pencil}
            variant="secondary"
            onPress={() => navigation.navigate(INVENTORY_ROUTES.PurchaseForm, { purchaseId })}
          />
          <Button label={t('purchaseDetail.cancel')} icon={CircleX} variant="danger" onPress={() => setConfirming('cancel')} />
        </View>
      ) : (
        <Text style={styles.caption}>
          {purchase.status === 'received'
            ? t('purchaseDetail.receivedNote')
            : t('purchaseDetail.cancelledNote')}
        </Text>
      )}

      <ConfirmSheet
        visible={confirming === 'receive'}
        title={t('purchaseDetail.receiveTitle')}
        message={t('purchaseDetail.receiveMessage')}
        confirmLabel={t('purchaseDetail.receive')}
        confirmIcon={PackageCheck}
        loading={receive.isPending}
        onConfirm={onReceive}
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
