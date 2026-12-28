// Inventory: goods of a purchase going back to the supplier (D30 W5).
import React, { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Banner, Button, ChipRow, ScreenScaffold, ScreenState, StickyActionBar, TextField, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { formatQuantity } from '../components/format';
import { QuantityStepper } from '../components/QuantityStepper';
import { makeScreenStyles } from '../components/screenStyles';
import { useReturnToSupplier } from '../hooks/buying';
import { useEntryKey } from '../hooks/entryKey';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useProducts, usePurchase } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function ReturnGoodsScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.ReturnGoods>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { purchaseId } = route.params;
  const result = usePurchase(purchaseId);
  const products = useProducts();
  const { locations } = useSelectedLocation();
  const send = useReturnToSupplier(purchaseId);
  const entry = useEntryKey();
  const toast = useToast();
  const [chosenProduct, setProduct] = useState<string | null>(null);
  const [chosenPlace, setPlace] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const purchase = result.data;
  if (!purchase || !products.data) {
    return <ScreenState query={purchase ? products : result} errorTitle={t('purchaseDetail.error')} />;
  }

  // What can still go back, per product: what arrived less what already went back.
  const room = new Map<string, number>();
  for (const item of purchase.items ?? []) {
    room.set(item.product_id, (room.get(item.product_id) ?? 0) + (item.quantity_received ?? 0));
  }
  for (const gone of purchase.returned ?? []) {
    room.set(gone.product_id, (room.get(gone.product_id) ?? 0) - gone.quantity);
  }
  const choices = [...room].filter(([, most]) => most > 0);
  const [first] = choices;
  if (!first) {
    return (
      <ScreenScaffold>
        <Banner tone="info" title={t('returns.none')} />
      </ScreenScaffold>
    );
  }

  const productId = chosenProduct ?? first[0];
  const product = products.data.find(item => item.id === productId);
  const most = Math.round((room.get(productId) ?? 0) * 100) / 100;
  // Where this product is now; the goods leave one of those places.
  const places = locations.filter(place =>
    (product?.stock ?? []).some(level => level.location_id === place.id && level.quantity > 0),
  );
  const locationId = places.find(place => place.id === chosenPlace)?.id ?? places[0]?.id;
  const amount = Number(quantity);
  const tooMany = amount > most;
  const ready = !!locationId && quantity.trim() !== '' && amount > 0 && !tooMany && reason.trim() !== '';

  // Records the goods leaving for the supplier.
  const onSend = async () => {
    if (!locationId) return;
    setError(null);
    try {
      await send.mutateAsync({
        key: entry.key,
        input: { product_id: productId, location_id: locationId, quantity: amount, reason: reason.trim() },
      });
      entry.renew();
      hapticSuccess();
      toast.success(t('returns.done'));
      navigation.goBack();
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  };

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar
          stacked
          leading={
            error ? (
              <Banner tone="danger" title={writeErrorTitle(error)}>
                {error}
              </Banner>
            ) : undefined
          }
        >
          <Button label={t('returns.send')} size="lg" disabled={!ready} loading={send.isPending} onPress={onSend} />
        </StickyActionBar>
      }
    >
      <Text style={styles.question} accessibilityRole="header">
        {t('returns.title')}
      </Text>
      <Text style={styles.caption}>{t('returns.product')}</Text>
      <ChipRow
        options={choices.map(([id]) => ({
          value: id,
          label: products.data.find(item => item.id === id)?.name ?? t('shared.product'),
        }))}
        value={productId}
        onChange={setProduct}
      />
      <Text style={styles.caption}>{t('returns.from')}</Text>
      <ChipRow
        options={places.map(place => ({ value: place.id, label: place.name }))}
        value={locationId ?? ''}
        onChange={setPlace}
      />
      <QuantityStepper
        label={t('returns.quantity')}
        value={quantity}
        onChange={setQuantity}
        unit={product?.unit}
        error={tooMany ? t('returns.most', { quantity: formatQuantity(most, product?.unit) }) : undefined}
      />
      <TextField label={t('returns.reason')} value={reason} onChangeText={setReason} maxLength={200} />
    </ScreenScaffold>
  );
}
