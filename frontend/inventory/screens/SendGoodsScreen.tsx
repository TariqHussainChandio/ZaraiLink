// Inventory: Move goods. Choose where from and where to, say how many of each, and send; they are on the way until
// received (D30 W4).
import { CircleCheck, Plus, Truck, Undo2, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Chip,
  EmptyState,
  IconButton,
  ListGroup,
  ScreenScaffold,
  ScreenState,
  Sheet,
  StickyActionBar,
  TextField,
} from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { formatQuantity, levelAt } from '../components/format';
import { GoodsPicture } from '../components/GoodsPicture';
import { QuantityStepper } from '../components/QuantityStepper';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { useEntryKey } from '../hooks/entryKey';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useProducts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useCancelTransfer, useSendGoods } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import type { Transfer } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function SendGoodsScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Send>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations, workLocation } = useSelectedLocation();
  const products = useProducts();
  const send = useSendGoods();
  const cancel = useCancelTransfer();
  const { key, renew } = useEntryKey();
  const [chosenFrom, setFrom] = useState(route.params?.fromLocationId);
  const [chosenTo, setTo] = useState(route.params?.toLocationId);
  // The goods being sent and the typed amount of each, in the order they were added.
  const [lines, setLines] = useState<{ productId: string; quantity: string }[]>(() =>
    route.params?.productId ? [{ productId: route.params.productId, quantity: '' }] : [],
  );
  const [adding, setAdding] = useState(false);
  const [vehicle, setVehicle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Transfer | null>(null);
  const [calledBack, setCalledBack] = useState(false);

  const from = chosenFrom ?? workLocation?.id;
  const destinations = locations.filter(place => place.id !== from);
  // With only one other place, "to" is already answered.
  const to = destinations.some(place => place.id === chosenTo)
    ? chosenTo
    : destinations.length === 1
      ? destinations[0]?.id
      : undefined;
  const placeName = (id?: string) => locations.find(place => place.id === id)?.name ?? '';

  if (!products.data) {
    return <ScreenState query={products} errorTitle={t('productList.error')} />;
  }
  const byId = new Map(products.data.map(product => [product.id, product]));
  const here = (productId: string) => {
    const product = byId.get(productId);
    return product && from ? levelAt(product, from) : 0;
  };
  const offered = products.data.filter(
    product => product.is_active && here(product.id) > 0 && !lines.some(line => line.productId === product.id),
  );
  const amount = (text: string) => Number(text);
  const problemOf = (line: { productId: string; quantity: string }) => {
    if (line.quantity.trim() === '') return undefined;
    const value = amount(line.quantity);
    if (!Number.isFinite(value) || value <= 0 || Math.round(value * 100) / 100 !== value) return t('move.badAmount');
    return value > here(line.productId) ? t('operation.notEnough') : undefined;
  };
  const ready =
    !!from && !!to && lines.length > 0 && lines.every(line => line.quantity.trim() !== '' && !problemOf(line));
  const change = (productId: string, quantity: string) =>
    setLines(current => current.map(line => (line.productId === productId ? { ...line, quantity } : line)));

  // Sends the goods: they leave the first place now.
  const onSend = async () => {
    if (!from || !to) return;
    setError(null);
    try {
      const transfer = await send.mutateAsync({
        key,
        input: {
          from_location_id: from,
          to_location_id: to,
          lines: lines.map(line => ({ product_id: line.productId, quantity: amount(line.quantity) })),
          vehicle: vehicle.trim() || null,
        },
      });
      renew();
      hapticSuccess();
      setSent(transfer);
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  };

  // Undo: the goods come back, if they have not been received.
  const onCallBack = async () => {
    if (!sent) return;
    setError(null);
    try {
      await cancel.mutateAsync(sent.id);
      hapticSuccess();
      setCalledBack(true);
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  };

  const problem = error ? (
    <Banner tone="danger" title={writeErrorTitle(error)}>
      {error}
    </Banner>
  ) : null;

  if (sent) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.saved} accessibilityLiveRegion="polite">
          {calledBack ? (
            <>
              <Undo2 color={theme.colors.ink} size={theme.space[12]} />
              <Text style={styles.question}>{t('saved.undoneTitle')}</Text>
              <Text style={styles.sentence}>{t('saved.undoneBody')}</Text>
            </>
          ) : (
            <>
              <CircleCheck color={theme.colors.status.success.mark} size={theme.space[12]} />
              <Text style={styles.question}>{t('move.sentTitle')}</Text>
              <Text style={styles.sentence}>{t('move.sentBody', { place: placeName(sent.to_location_id) })}</Text>
            </>
          )}
        </View>
        {problem}
        <Button label={t('saved.done')} onPress={() => navigation.goBack()} />
        {calledBack ? null : (
          <Button label={t('saved.undo')} icon={Undo2} variant="secondary" loading={cancel.isPending} onPress={onCallBack} />
        )}
      </ScrollView>
    );
  }

  const chips = (label: string, choices: typeof locations, value: string | undefined, pick: (id: string) => void) => (
    <View style={styles.actions}>
      <Text style={styles.overline}>{label}</Text>
      <View style={styles.wrap}>
        {choices.map(place => (
          <Chip key={place.id} label={place.name} selected={place.id === value} onPress={() => pick(place.id)} />
        ))}
      </View>
    </View>
  );

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar stacked leading={problem ?? <Text style={styles.caption}>{t('move.explain')}</Text>}>
          <Button label={t('move.send')} icon={Truck} size="lg" disabled={!ready} loading={send.isPending} onPress={onSend} />
        </StickyActionBar>
      }
    >
      <Text style={styles.question} accessibilityRole="header">
        {t('move.question')}
      </Text>
      {chips(t('operation.from'), locations, from, setFrom)}
      {chips(t('operation.to'), destinations, to, setTo)}

      {lines.map(line => {
        const product = byId.get(line.productId);
        if (!product) return null;
        return (
          <View key={line.productId} style={styles.line}>
            <View style={styles.row}>
              <GoodsPicture productId={product.id} name={product.name} />
              <View style={styles.grow}>
                <Text style={styles.name}>{product.name}</Text>
                <Text style={styles.caption}>
                  {t('operation.here', { quantity: formatQuantity(here(product.id), product.unit) })}
                </Text>
              </View>
              <IconButton
                icon={X}
                label={t('move.remove', { name: product.name })}
                onPress={() => setLines(current => current.filter(item => item.productId !== line.productId))}
              />
            </View>
            <QuantityStepper
              label={t('move.howMany', { name: product.name })}
              value={line.quantity}
              onChange={value => change(line.productId, value)}
              unit={product.unit}
              error={problemOf(line)}
            />
          </View>
        );
      })}
      <Button label={t('move.addGoods')} icon={Plus} variant="secondary" onPress={() => setAdding(true)} />
      <TextField label={t('move.vehicle')} optional value={vehicle} onChangeText={setVehicle} maxLength={80} />

      <Sheet visible={adding} onClose={() => setAdding(false)} title={t('move.pickTitle')} scroll>
        {offered.length === 0 ? (
          <EmptyState title={t('move.nothingTitle')} description={t('move.nothingBody', { place: placeName(from) })} />
        ) : (
          <ListGroup>
            {offered.map(product => {
              const quantity = t('operation.here', { quantity: formatQuantity(here(product.id), product.unit) });
              return (
                <SpokenRow
                  key={product.id}
                  label={`${product.name}, ${quantity}`}
                  leading={<GoodsPicture productId={product.id} name={product.name} />}
                  title={product.name}
                  meta={quantity}
                  onPress={() => {
                    setLines(current => [...current, { productId: product.id, quantity: '' }]);
                    setAdding(false);
                  }}
                />
              );
            })}
          </ListGroup>
        )}
      </Sheet>
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  const { colors, space, radius, borders, typography } = theme;
  return {
    ...makeScreenStyles(theme),
    ...StyleSheet.create({
      line: {
        gap: space[3],
        padding: space[3],
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: borders.hairline,
        borderColor: colors.line,
      },
      name: { ...typography.title, color: colors.ink },
      saved: { alignItems: 'center', gap: space[3], paddingVertical: space[8] },
      sentence: { ...typography.bodyLg, color: colors.ink, textAlign: 'center' },
    }),
  };
}
