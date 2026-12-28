// Inventory: counts what arrived of a load; anything short is recorded as a loss with the dealer's reason (D30 W4).
import { CircleCheck } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, ScreenScaffold, ScreenState, StickyActionBar, TextField } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatDateTime, formatQuantity } from '../components/format';
import { QuantityStepper } from '../components/QuantityStepper';
import { makeScreenStyles } from '../components/screenStyles';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useProducts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useCancelTransfer, useReceiveGoods, useTransfer } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function ReceiveScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Receive>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations } = useSelectedLocation();
  const products = useProducts();
  const result = useTransfer(route.params.transferId);
  const receive = useReceiveGoods();
  const cancel = useCancelTransfer();
  // What the dealer typed; a line not touched is taken as all of it arrived.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [done, setDone] = useState<'received' | 'calledBack' | null>(null);
  const placeName = (id: string) => locations.find(place => place.id === id)?.name ?? '';

  const transfer = result.data;
  if (!transfer || !products.data) {
    return <ScreenState query={transfer ? products : result} errorTitle={t('move.error')} />;
  }

  const lines = transfer.lines.map(line => {
    const product = products.data.find(item => item.id === line.product_id);
    const text = typed[line.product_id] ?? String(line.quantity_sent);
    const value = Number(text);
    const valid =
      text.trim() !== '' && value >= 0 && value <= line.quantity_sent && Math.round(value * 100) / 100 === value;
    return { ...line, name: product?.name ?? '', unit: product?.unit, text, value, valid };
  });
  const allValid = lines.every(line => line.valid);
  const short = allValid
    ? lines.filter(line => line.value < line.quantity_sent).map(line => ({ ...line, missing: line.quantity_sent - line.value }))
    : [];
  const ready = allValid && (short.length === 0 || reason.trim() !== '');

  // Puts what arrived into the second place.
  const onReceive = async () => {
    setError(null);
    try {
      await receive.mutateAsync({
        transferId: transfer.id,
        input: {
          lines: lines.map(line => ({ product_id: line.product_id, quantity: line.value })),
          shortage_reason: short.length > 0 ? reason.trim() : null,
        },
      });
      hapticSuccess();
      setDone('received');
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  };

  // Sends nothing: the goods go back into the first place.
  const onCallBack = async () => {
    setCalling(false);
    setError(null);
    try {
      await cancel.mutateAsync(transfer.id);
      hapticSuccess();
      setDone('calledBack');
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  };

  if (done) {
    const place = placeName(done === 'received' ? transfer.to_location_id : transfer.from_location_id);
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.saved} accessibilityLiveRegion="polite">
          <CircleCheck color={theme.colors.status.success.mark} size={theme.space[12]} />
          <Text style={styles.question}>{t('saved.title')}</Text>
          <Text style={styles.sentence}>{t(`move.${done}`, { place })}</Text>
        </View>
        <Button label={t('saved.done')} onPress={() => navigation.goBack()} />
      </ScrollView>
    );
  }

  const open = transfer.status === 'sent';
  return (
    <ScreenScaffold
      footer={
        open ? (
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
            <Button label={t('move.receive')} size="lg" disabled={!ready} loading={receive.isPending} onPress={onReceive} />
          </StickyActionBar>
        ) : undefined
      }
    >
      <Text style={styles.question} accessibilityRole="header">
        {t('move.countArrived')}
      </Text>
      <Text style={styles.body}>
        {t('move.route', { from: placeName(transfer.from_location_id), to: placeName(transfer.to_location_id) })}
      </Text>
      <Text style={styles.caption}>
        {[t('move.sentAt', { time: formatDateTime(transfer.sent_at) }), transfer.vehicle].filter(Boolean).join(' · ')}
      </Text>
      {open ? null : <Banner tone="info" title={t(`move.closed.${transfer.status}`)} />}

      {open
        ? lines.map(line => (
            <QuantityStepper
              key={line.product_id}
              label={t('move.arrivedOf', { name: line.name, quantity: formatQuantity(line.quantity_sent, line.unit) })}
              value={line.text}
              onChange={value => setTyped(current => ({ ...current, [line.product_id]: value }))}
              unit={line.unit}
              error={line.valid ? undefined : t('move.moreThanSent')}
            />
          ))
        : null}
      {short.length > 0 ? (
        <>
          <Banner tone="warning" title={t('move.shortTitle')}>
            {short.map(line => t('move.short', { quantity: formatQuantity(line.missing, line.unit), name: line.name })).join('\n')}
          </Banner>
          <TextField label={t('move.shortReason')} value={reason} onChangeText={setReason} maxLength={300} />
        </>
      ) : null}
      {open ? (
        <Button label={t('move.callBack')} variant="secondary" loading={cancel.isPending} onPress={() => setCalling(true)} />
      ) : null}
      <ConfirmSheet
        visible={calling}
        title={t('move.callBackTitle')}
        message={t('move.callBackBody', { place: placeName(transfer.from_location_id) })}
        confirmLabel={t('move.callBack')}
        onConfirm={onCallBack}
        loading={cancel.isPending}
        onClose={() => setCalling(false)}
      />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  const { colors, space, typography } = theme;
  return {
    ...makeScreenStyles(theme),
    ...StyleSheet.create({
      saved: { alignItems: 'center', gap: space[3], paddingVertical: space[8] },
      sentence: { ...typography.bodyLg, color: colors.ink, textAlign: 'center' },
    }),
  };
}
