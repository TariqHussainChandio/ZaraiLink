// Inventory: Count goods. Pick a place, say how many there are of each product, look over the differences and post
// them. Nothing changes until then, and goods sold while counting stay sold (D30 W4).
import { CircleCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Banner,
  Button,
  Chip,
  EmptyState,
  ScreenScaffold,
  ScreenState,
  Spinner,
  StickyActionBar,
  TextField,
} from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatQuantity, levelAt } from '../components/format';
import { GoodsPicture } from '../components/GoodsPicture';
import { makeScreenStyles } from '../components/screenStyles';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import { useProducts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useCancelCount, usePostCount, useSaveCountLine, useStartCount } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import type { StockCount } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function CountScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Count>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations, scopeId, isPending } = useSelectedLocation();
  const [chosen, setChosen] = useState(route.params?.locationId);
  // One place needs no question; the app bar's place answers it too.
  const locationId = chosen ?? scopeId ?? (locations.length === 1 ? locations[0]?.id : undefined);

  if (locationId) {
    return <Count key={locationId} locationId={locationId} onDone={() => navigation.goBack()} />;
  }
  if (isPending) return <Spinner />;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.question} accessibilityRole="header">
        {t('count.which')}
      </Text>
      <View style={styles.wrap}>
        {locations.map(place => (
          <Chip key={place.id} label={place.name} selected={false} onPress={() => setChosen(place.id)} />
        ))}
      </View>
    </ScrollView>
  );
}

// The count of one place: started (or reopened) as the screen opens.
function Count({ locationId, onDone }: { locationId: string; onDone: () => void }) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations } = useSelectedLocation();
  const products = useProducts();
  const { mutateAsync: start } = useStartCount();
  const save = useSaveCountLine();
  const post = usePostCount();
  const cancel = useCancelCount();
  const [count, setCount] = useState<StockCount | null>(null);
  // Typed but not yet saved, by product.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<'post' | 'cancel' | null>(null);
  const [corrected, setCorrected] = useState<number | null>(null);
  const started = useRef(false);

  // Starts the count, or reads the unfinished one.
  const open = useCallback(async () => {
    setError(null);
    try {
      setCount(await start(locationId));
    } catch (err) {
      setError(writeErrorMessage(err));
    }
  }, [start, locationId]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    open();
  }, [open]);

  const problem = error ? (
    <Banner tone="danger" title={writeErrorTitle(error)}>
      {error}
    </Banner>
  ) : null;

  if (corrected !== null) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.saved} accessibilityLiveRegion="polite">
          <CircleCheck color={theme.colors.status.success.mark} size={theme.space[12]} />
          <Text style={styles.question}>{t('saved.title')}</Text>
          <Text style={styles.sentence}>
            {corrected === 0 ? t('count.nothingChanged') : t('count.corrected', { count: corrected })}
          </Text>
        </View>
        <Button label={t('saved.done')} onPress={onDone} />
      </ScrollView>
    );
  }
  if (!count || !products.data) {
    if (problem) {
      return (
        <View style={[styles.screen, styles.content]}>
          {problem}
          <Button label={t('count.tryAgain')} onPress={open} />
        </View>
      );
    }
    return products.data ? <Spinner /> : <ScreenState query={products} errorTitle={t('productList.error')} />;
  }

  const rows = count.lines
    .flatMap(line => {
      const product = products.data.find(item => item.id === line.product_id);
      if (!product) return [];
      // Until a line is counted, what the records say is the stock there now.
      const expected = line.expected ?? levelAt(product, locationId);
      const text = typed[line.product_id] ?? (line.counted == null ? '' : String(line.counted));
      const value = Number(text);
      const valid = text.trim() === '' || (value >= 0 && Math.round(value * 100) / 100 === value);
      return [{ line, product, expected, text, value, valid }];
    })
    .sort((a, b) => a.product.name.localeCompare(b.product.name));
  const counted = rows.filter(row => row.text.trim() !== '' && row.valid);
  const differences = counted.filter(row => row.value !== row.expected);

  // Saves one line, when what is on screen differs from what is saved. Returns false when the server refused.
  const saveLine = async (productId: string, text: string) => {
    const saved = count.lines.find(line => line.product_id === productId)?.counted ?? null;
    const value = text.trim() === '' ? null : Number(text);
    if (value === saved || (value !== null && !(value >= 0 && Math.round(value * 100) / 100 === value))) return true;
    setError(null);
    try {
      setCount(await save.mutateAsync({ countId: count.id, productId, counted: value }));
      return true;
    } catch (err) {
      setError(writeErrorMessage(err));
      return false;
    }
  };

  // Saves anything typed and not yet saved, one line at a time.
  const saveAll = async () => {
    for (const [productId, text] of Object.entries(typed)) {
      if (!(await saveLine(productId, text))) return false;
    }
    return true;
  };

  const onReview = async () => {
    if (await saveAll()) setAsking('post');
  };

  const onLater = async () => {
    if (await saveAll()) onDone();
  };

  const onConfirm = async () => {
    setError(null);
    try {
      if (asking === 'cancel') {
        await cancel.mutateAsync(count.id);
        onDone();
      } else {
        const result = await post.mutateAsync(count.id);
        hapticSuccess();
        setCorrected(result.corrected);
      }
    } catch (err) {
      setError(writeErrorMessage(err));
    }
    setAsking(null);
  };

  const summary =
    differences.length === 0
      ? t('count.allMatch')
      : differences
          .map(row =>
            t(row.value < row.expected ? 'count.shortOf' : 'count.extraOf', {
              name: row.product.name,
              quantity: formatQuantity(Math.abs(Math.round((row.value - row.expected) * 100) / 100), row.product.unit),
            }),
          )
          .join('\n');

  return (
    <ScreenScaffold
      footer={
        rows.length === 0 ? undefined : (
          <StickyActionBar
            stacked
            leading={problem ?? <Text style={styles.caption}>{t('count.explain')}</Text>}
          >
            <Button label={t('count.review')} size="lg" disabled={counted.length === 0} onPress={onReview} />
            <Button label={t('count.later')} variant="secondary" onPress={onLater} />
          </StickyActionBar>
        )
      }
    >
      <Text style={styles.question} accessibilityRole="header">
        {t('count.question', { place: locations.find(place => place.id === locationId)?.name ?? '' })}
      </Text>
      <Text style={styles.caption}>{t('count.progress', { done: counted.length, total: rows.length })}</Text>
      {rows.length === 0 ? <EmptyState title={t('count.emptyTitle')} description={t('count.emptyBody')} /> : null}

      {rows.map(({ product, expected, text, value, valid }) => {
        const difference = Math.round((value - expected) * 100) / 100;
        const state =
          text.trim() === '' || !valid
            ? { label: t('count.notCounted'), tone: 'neutral' as const }
            : difference === 0
              ? { label: t('count.matches'), tone: 'success' as const }
              : {
                  label: t(difference < 0 ? 'count.short' : 'count.extra', {
                    quantity: formatQuantity(Math.abs(difference), product.unit),
                  }),
                  tone: 'warning' as const,
                };
        return (
          <View key={product.id} style={styles.line}>
            <View style={styles.row}>
              <GoodsPicture productId={product.id} name={product.name} />
              <View style={styles.grow}>
                <Text style={styles.name}>{product.name}</Text>
                <Text style={styles.caption}>
                  {t('count.expected', { quantity: formatQuantity(expected, product.unit) })}
                </Text>
              </View>
              <Badge label={state.label} tone={state.tone} size="sm" />
            </View>
            <View style={styles.entry}>
              <View style={styles.grow}>
                <TextField
                  // The card already names the product; a screen reader, which reads the box alone, is told it again.
                  label={t('count.countedShort')}
                  accessibilityLabel={t('count.counted', { name: product.name })}
                  value={text}
                  onChangeText={next => setTyped(current => ({ ...current, [product.id]: next }))}
                  onEndEditing={() => saveLine(product.id, text)}
                  keyboardType="decimal-pad"
                  numeric
                  suffix={product.unit}
                  error={valid ? undefined : t('move.badAmount')}
                />
              </View>
              <Button
                label={t('count.same')}
                accessibilityLabel={t('count.sameFor', { name: product.name })}
                variant="secondary"
                onPress={() => {
                  setTyped(current => ({ ...current, [product.id]: String(expected) }));
                  saveLine(product.id, String(expected));
                }}
              />
            </View>
          </View>
        );
      })}
      {rows.length > 0 ? <Button label={t('count.cancel')} variant="quiet" onPress={() => setAsking('cancel')} /> : null}

      <ConfirmSheet
        visible={asking !== null}
        title={asking === 'cancel' ? t('count.cancelTitle') : t('count.postTitle')}
        message={asking === 'cancel' ? t('count.cancelBody') : summary}
        confirmLabel={asking === 'cancel' ? t('count.cancel') : t('count.post')}
        destructive={asking === 'cancel'}
        loading={post.isPending || cancel.isPending}
        onConfirm={onConfirm}
        onClose={() => setAsking(null)}
      />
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
        gap: space[2],
        padding: space[3],
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: borders.hairline,
        borderColor: colors.line,
      },
      entry: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
      name: { ...typography.title, color: colors.ink },
      saved: { alignItems: 'center', gap: space[3], paddingVertical: space[8] },
      sentence: { ...typography.bodyLg, color: colors.ink, textAlign: 'center' },
    }),
  };
}
