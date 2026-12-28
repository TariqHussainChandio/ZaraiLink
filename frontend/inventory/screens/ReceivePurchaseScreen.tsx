// Inventory: what arrived of a purchase, in part or whole, with the lot and expiry printed on the goods (D30 W5).
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Banner, Button, ChipRow, ScreenScaffold, ScreenState, StickyActionBar, TextField, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { expiryFromMonth } from '../components/expiry';
import { formatDate, formatMoney, formatQuantity } from '../components/format';
import { QuantityStepper } from '../components/QuantityStepper';
import { makeScreenStyles } from '../components/screenStyles';
import { useReceiveLines } from '../hooks/buying';
import { useEntryKey } from '../hooks/entryKey';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useProducts, usePurchase } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { usePakistanDay } from '../hooks/pakistanDay';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

interface Entry {
  quantity?: string;
  locationId?: string;
  lot?: string;
  expiry?: string;
}

export function ReceivePurchaseScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.ReceivePurchase>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { purchaseId } = route.params;
  const result = usePurchase(purchaseId);
  const products = useProducts();
  const { locations } = useSelectedLocation();
  const receive = useReceiveLines(purchaseId);
  const entry = useEntryKey();
  const toast = useToast();
  const today = usePakistanDay();
  // What the dealer changed; a line not touched is taken as all that is still due.
  const [typed, setTyped] = useState<Record<string, Entry>>({});
  const [error, setError] = useState<string | null>(null);

  const purchase = result.data;
  if (!purchase || !products.data) {
    return <ScreenState query={purchase ? products : result} errorTitle={t('purchaseDetail.error')} />;
  }
  const places = locations.filter(place => place.is_active);

  const lines = (purchase.items ?? [])
    .map(item => ({ item, due: Math.round((item.quantity - (item.quantity_received ?? 0)) * 100) / 100 }))
    .filter(({ due }) => due > 0)
    .map(({ item, due }) => {
      const values = typed[item.id] ?? {};
      const product = products.data.find(candidate => candidate.id === item.product_id);
      const text = values.quantity ?? String(due);
      const quantity = text.trim() === '' ? 0 : Number(text);
      const valid = quantity >= 0 && quantity <= due && Math.round(quantity * 100) / 100 === quantity;
      const expiryText = values.expiry ?? '';
      const expiry = expiryText.trim() === '' ? null : expiryFromMonth(expiryText);
      const expiryError =
        expiryText.trim() === ''
          ? undefined
          : expiry === null
            ? t('arrival.expiryError')
            : expiry < today
              ? t('arrival.expiryPast')
              : undefined;
      return {
        item,
        due,
        product,
        name: product?.name ?? t('shared.product'),
        text,
        quantity,
        valid,
        locationId: values.locationId ?? item.location_id,
        lot: values.lot ?? '',
        expiryText,
        expiry,
        expiryError,
      };
    });
  const arriving = lines.filter(line => line.quantity > 0);
  const ready = arriving.length > 0 && lines.every(line => line.valid && !line.expiryError);

  const change = (itemId: string, values: Entry) =>
    setTyped(current => ({ ...current, [itemId]: { ...current[itemId], ...values } }));

  // The product's average after this receipt, worked out as the database does.
  const newCost = (line: (typeof lines)[number]) => {
    const { product, item, quantity } = line;
    if (item.unit_cost == null || product?.cost_price == null || quantity <= 0 || !line.valid) return null;
    const onHand = product.total_quantity;
    const after =
      onHand === 0
        ? item.unit_cost
        : Math.round(((onHand * product.cost_price + quantity * item.unit_cost) / (onHand + quantity)) * 100) / 100;
    return after === product.cost_price
      ? null
      : t('arrival.cost', { name: line.name, from: formatMoney(product.cost_price), to: formatMoney(after) });
  };

  // Records what arrived.
  const onReceive = async () => {
    setError(null);
    try {
      await receive.mutateAsync({
        key: entry.key,
        input: {
          lines: arriving.map(line => ({
            item_id: line.item.id,
            quantity: line.quantity,
            location_id: line.locationId,
            lot_number: line.lot.trim() || null,
            expiry_date: line.expiry,
          })),
        },
      });
      entry.renew();
      hapticSuccess();
      toast.success(t('arrival.done'));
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
          <Button label={t('arrival.receive')} size="lg" disabled={!ready} loading={receive.isPending} onPress={onReceive} />
        </StickyActionBar>
      }
    >
      <Text style={styles.question} accessibilityRole="header">
        {t('arrival.title')}
      </Text>
      {lines.map(line => {
        const cost = newCost(line);
        return (
          <View key={line.item.id} style={styles.actions}>
            <Text style={[styles.body, theme.typography.title]} accessibilityRole="header">
              {t('arrival.due', { name: line.name, quantity: formatQuantity(line.due, line.product?.unit) })}
            </Text>
            <QuantityStepper
              label={t('arrival.arriving')}
              value={line.text}
              onChange={quantity => change(line.item.id, { quantity })}
              unit={line.product?.unit}
              error={line.valid ? undefined : t('arrival.tooMany')}
            />
            {places.length > 1 ? (
              <>
                <Text style={styles.caption}>{t('arrival.into')}</Text>
                <ChipRow
                  options={places.map(place => ({ value: place.id, label: place.name }))}
                  value={line.locationId}
                  onChange={locationId => change(line.item.id, { locationId })}
                />
              </>
            ) : null}
            <TextField
              label={t('arrival.lotNumber')}
              accessibilityLabel={t('arrival.lotNumberFor', { name: line.name })}
              value={line.lot}
              onChangeText={lot => change(line.item.id, { lot })}
              maxLength={60}
              optional
            />
            <TextField
              label={t('arrival.expiry')}
              accessibilityLabel={t('arrival.expiryFor', { name: line.name })}
              value={line.expiryText}
              onChangeText={expiry => change(line.item.id, { expiry })}
              keyboardType="numbers-and-punctuation"
              maxLength={7}
              helper={line.expiry && !line.expiryError ? t('arrival.until', { date: formatDate(line.expiry) }) : t('arrival.expiryHelp')}
              error={line.expiryError}
              optional
            />
            {cost ? <Text style={styles.caption}>{cost}</Text> : null}
          </View>
        );
      })}
      {arriving.length === 0 ? <Banner tone="info" title={t('arrival.nothing')} /> : null}
    </ScreenScaffold>
  );
}
