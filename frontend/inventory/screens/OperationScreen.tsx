// Inventory: I sold, Goods came and one product's count: pick the goods, say how many, read it back (D30).
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, Undo2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import {
  Banner,
  Button,
  Chip,
  EmptyState,
  ScreenScaffold,
  ScreenState,
  StickyActionBar,
  TextField,
} from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { hapticSuccess } from '../../utils/haptics';
import { formatQuantity } from '../components/format';
import { cappedText, optionalNumber, positiveNumber, TEXT_LIMITS } from '../components/formValues';
import { GoodsPicture } from '../components/GoodsPicture';
import { QuantityStepper } from '../components/QuantityStepper';
import { makeScreenStyles } from '../components/screenStyles';
import { useEntryKey } from '../hooks/entryKey';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import {
  useAdjustment,
  useProduct,
  useProducts,
  useStockIn,
  useStockOut,
  useUndoMovement,
} from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import type { Movement, ProductView, StockOperation } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** Why stock left, as the dealer thinks of it. Own use is recorded as OTHER with the words "Own use" (SRDS §22). */
type OutReason = 'LOCAL_SALE' | 'DAMAGE' | 'EXPIRY' | 'OWN_USE' | 'OTHER';

const OUT_REASONS: readonly OutReason[] = ['LOCAL_SALE', 'DAMAGE', 'EXPIRY', 'OWN_USE', 'OTHER'];

/** Stored in the movement's reason, so they stay in English whatever the app's language: the ledger, its reports and
 * the CSV export read the same for every viewer (D21). */
const OWN_USE = 'Own use';
const COUNTED = 'Count';

// Amounts offered beside the − and + buttons, so the common ones need no typing.
const QUICK_AMOUNTS = ['5', '10', '20'] as const;

// Past this many products the pick screen also offers a search box.
const SEARCH_FROM = 7;

// The quantity rule depends on the operation: a count may be zero, a movement may not.
function makeSchema(operation: StockOperation, t: InventoryText) {
  return z.object({
    locationId: z.string().min(1, t('operation.chooseLocation')),
    quantity:
      operation === 'adjust'
        ? optionalNumber(t).refine(value => value !== '', t('operation.countRequired'))
        : positiveNumber(t),
    outReason: z.enum(['LOCAL_SALE', 'DAMAGE', 'EXPIRY', 'OWN_USE', 'OTHER']),
    note: cappedText(t, TEXT_LIMITS.text - `${OWN_USE}: `.length),
  });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** What was saved, kept to read it back and to undo it. */
interface Saved {
  movement: Movement;
  sentence: string;
  left: string;
}

/** Step 1 is tapping the picture, step 2 the number. The server applies each entry in one transaction and refuses a
 * quantity that would take a location below zero; that refusal is shown here, as sent. */
export function OperationScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Operation>) {
  const { operation, productId: initialProductId, fromLocationId } = route.params;
  const [productId, setProductId] = useState(initialProductId);
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  if (!productId) return <PickGoods operation={operation} onPick={setProductId} />;
  return (
    <View style={styles.screen}>
      <Entry
        key={productId}
        operation={operation}
        productId={productId}
        from={fromLocationId}
        // A dealer who came from a product's own page is not sent back to the pictures.
        onChangeGoods={initialProductId ? undefined : () => setProductId(undefined)}
        onDone={() => navigation.goBack()}
      />
    </View>
  );
}

// Step 1: the goods, as large pictures.
function PickGoods({ operation, onPick }: { operation: StockOperation; onPick: (productId: string) => void }) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const result = useProducts();
  const { workLocation: location } = useSelectedLocation();
  const [query, setQuery] = useState('');
  const active = (result.data ?? []).filter(product => product.is_active);
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? active.filter(item => item.name.toLowerCase().includes(needle) || item.sku.toLowerCase().includes(needle))
    : active;
  const here = (product: ProductView) =>
    product.stock?.find(level => level.location_id === location?.id)?.quantity ?? 0;

  if (!result.data) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('productList.error')} />
      </View>
    );
  }
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.step}>{t('operation.step', { step: 1 })}</Text>
      <Text style={styles.question} accessibilityRole="header">
        {t(`operation.pick.${operation}`)}
      </Text>
      {active.length >= SEARCH_FROM ? (
        <TextField
          placeholder={t('productList.search')}
          accessibilityLabel={t('productList.searchLabel')}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
        />
      ) : null}
      {active.length === 0 ? (
        <EmptyState title={t('productList.emptyTitle')} description={t('productList.emptyDescription')} />
      ) : (
        <View style={styles.grid}>
          {shown.map(product => {
            const quantity = t('operation.here', { quantity: formatQuantity(here(product), product.unit) });
            return (
              <Pressable
                key={product.id}
                style={styles.goods}
                onPress={() => onPick(product.id)}
                accessibilityRole="button"
                accessibilityLabel={`${product.name}, ${quantity}`}
                android_ripple={{ color: theme.colors.ripple }}
              >
                <GoodsPicture productId={product.id} name={product.name} size="lg" />
                <Text style={styles.goodsName}>{product.name}</Text>
                <Text style={styles.caption}>{quantity}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

interface EntryProps {
  operation: StockOperation;
  productId: string;
  /** The place the entry starts on, when it was opened from one. */
  from?: string;
  onChangeGoods?: () => void;
  onDone: () => void;
}

// Step 2: how many, then the entry read back.
function Entry({ operation, productId, from, onChangeGoods, onDone }: EntryProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { workLocation: location, locations } = useSelectedLocation();
  const product = useProduct(productId);
  const schema = useMemo(() => makeSchema(operation, t), [operation, t]);
  // One Idempotency-Key for this entry, kept through retries and edits until a confirmed save (F2).
  const { key, renew } = useEntryKey();
  const stockIn = useStockIn();
  const stockOut = useStockOut();
  const adjustment = useAdjustment();
  const undo = useUndoMovement();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [undone, setUndone] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      locationId: from ?? location?.id ?? '',
      quantity: '',
      outReason: 'LOCAL_SALE',
      note: '',
    },
  });
  const locationId = useWatch({ control, name: 'locationId' });
  const typed = useWatch({ control, name: 'quantity' });

  // The locations load after the form when the cache is cold: start from the app bar's location once it is known.
  useEffect(() => {
    if (location && !getValues('locationId')) setValue('locationId', location.id);
  }, [location, getValues, setValue]);

  if (!product.data) {
    return <ScreenState query={product} errorTitle={t('productForm.error')} />;
  }
  const { name, unit } = product.data;
  const available = product.data.stock?.find(level => level.location_id === locationId)?.quantity ?? 0;
  const placeName = (id: string) => locations.find(item => item.id === id)?.name ?? '';
  const amount = Number(typed);
  const hasAmount = typed.trim() !== '' && Number.isFinite(amount);
  // A count records the difference from what the app had.
  const difference = Math.round((amount - available) * 100) / 100;
  const nothingToCorrect = operation === 'adjust' && hasAmount && difference === 0;

  // The line under the number that says what saving will do.
  const preview = () => {
    if (!hasAmount) return null;
    if (operation === 'adjust') {
      if (difference === 0) return t('operation.matches');
      return t(difference > 0 ? 'operation.adds' : 'operation.removes', {
        quantity: formatQuantity(Math.abs(difference), unit),
      });
    }
    const after = Math.round((operation === 'in' ? available + amount : available - amount) * 100) / 100;
    return after < 0 ? t('operation.notEnough') : t('operation.after', { quantity: formatQuantity(after, unit) });
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const quantity = Number(values.quantity);
    const note = values.note.trim();
    const base = { product_id: productId, location_id: values.locationId };
    const words = { name, quantity: formatQuantity(quantity, unit) };
    try {
      let movement: Movement;
      let sentence: string;
      if (operation === 'in') {
        movement = await stockIn.mutateAsync({ key, input: { ...base, quantity, reason: note || null } });
        sentence = t('saved.in', words);
      } else if (operation === 'out') {
        const ownUse = values.outReason === 'OWN_USE';
        movement = await stockOut.mutateAsync({
          key,
          input: {
            ...base,
            quantity,
            source: values.outReason === 'OWN_USE' ? 'OTHER' : values.outReason,
            reason: ownUse ? (note ? `${OWN_USE}: ${note}` : OWN_USE) : note || null,
          },
        });
        sentence = t(`saved.out.${values.outReason}`, words);
      } else {
        const change = Math.round((quantity - available) * 100) / 100;
        movement = await adjustment.mutateAsync({
          key,
          input: {
            ...base,
            quantity: Math.abs(change),
            direction: change > 0 ? 'in' : 'out',
            reason: note ? `${COUNTED}: ${note}` : COUNTED,
          },
        });
        sentence = t('saved.adjust', words);
      }
      renew();
      hapticSuccess();
      setSaved({
        movement,
        sentence,
        left: t('saved.left', {
          quantity: formatQuantity(movement.quantity_after, unit),
          place: placeName(movement.location_id),
        }),
      });
    } catch (err) {
      setServerError(writeErrorMessage(err));
    }
  };

  const onUndo = async () => {
    if (!saved) return;
    setServerError(null);
    try {
      await undo.mutateAsync(saved.movement.id);
      hapticSuccess();
      setUndone(true);
    } catch (err) {
      setServerError(writeErrorMessage(err));
    }
  };

  const problem = serverError ? (
    <Banner tone="danger" title={writeErrorTitle(serverError)}>
      {serverError}
    </Banner>
  ) : null;

  if (saved) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.saved} accessibilityLiveRegion="polite">
          {undone ? (
            <>
              <Undo2 color={theme.colors.ink} size={theme.space[12]} />
              <Text style={styles.question}>{t('saved.undoneTitle')}</Text>
              <Text style={styles.sentence}>{t('saved.undoneBody')}</Text>
            </>
          ) : (
            <>
              <CircleCheck color={theme.colors.status.success.mark} size={theme.space[12]} />
              <Text style={styles.question}>{t('saved.title')}</Text>
              <Text style={styles.sentence}>{saved.sentence}</Text>
              <Text style={styles.sentence}>{saved.left}</Text>
            </>
          )}
        </View>
        {problem}
        <Button label={t('saved.done')} onPress={onDone} />
        {undone ? null : (
          <Button label={t('saved.undo')} icon={Undo2} variant="secondary" loading={undo.isPending} onPress={onUndo} />
        )}
      </ScrollView>
    );
  }

  // Chips that pick one of the dealer's places.
  const places = (label: string, field: 'locationId', choices: typeof locations) => (
    <View style={styles.actions}>
      <Text style={styles.overline}>{label}</Text>
      <Controller
        control={control}
        name={field}
        render={({ field: { onChange, value } }) => (
          <View style={styles.wrap}>
            {choices.map(item => (
              <Chip key={item.id} label={item.name} selected={item.id === value} onPress={() => onChange(item.id)} />
            ))}
          </View>
        )}
      />
      {errors[field] ? <Text style={styles.error}>{errors[field]?.message}</Text> : null}
    </View>
  );

  const line = preview();
  const saveLabel = hasAmount
    ? t(`operation.save.${operation}`, { quantity: formatQuantity(amount, unit) })
    : t('operation.saveEmpty');

  // Save stays in view with what it will do, and with why it was refused, however long the form is.
  const footer = (
    <StickyActionBar
      stacked
      leading={
        problem || line ? (
          <View style={styles.summary}>
            {problem}
            {line ? <Text style={styles.sentence}>{line}</Text> : null}
          </View>
        ) : undefined
      }
    >
      <Button label={saveLabel} size="lg" loading={isSubmitting} disabled={nothingToCorrect} onPress={handleSubmit(onSubmit)} />
    </StickyActionBar>
  );

  return (
    <ScreenScaffold footer={footer}>
      {onChangeGoods ? <Text style={styles.step}>{t('operation.step', { step: 2 })}</Text> : null}
      <Text style={styles.question} accessibilityRole="header">
        {t(`operation.question.${operation}`)}
      </Text>
      <View style={styles.chosen}>
        <GoodsPicture productId={productId} name={name} />
        <View style={styles.grow}>
          <Text style={styles.chosenName}>{name}</Text>
          <Text style={styles.body}>{t('operation.here', { quantity: formatQuantity(available, unit) })}</Text>
        </View>
        {onChangeGoods ? <Button label={t('operation.change')} variant="secondary" onPress={onChangeGoods} /> : null}
      </View>

      {locations.length > 1
        ? places(t('operation.where'), 'locationId', locations)
        : null}

      {operation === 'out' ? (
        <View style={styles.actions}>
          <Text style={styles.overline}>{t('operation.whyLeft')}</Text>
          <Controller
            control={control}
            name="outReason"
            // Five reasons do not fit one row on a phone, so they wrap (B4 verification F8).
            render={({ field: { onChange, value } }) => (
              <View style={styles.wrap}>
                {OUT_REASONS.map(option => (
                  <Chip
                    key={option}
                    label={t(`operation.outReasons.${option}`)}
                    selected={option === value}
                    onPress={() => onChange(option)}
                  />
                ))}
              </View>
            )}
          />
        </View>
      ) : null}

      <Controller
        control={control}
        name="quantity"
        render={({ field: { onChange, value } }) => (
          <View style={styles.actions}>
            <QuantityStepper
              label={t('operation.quantity')}
              value={value}
              onChange={onChange}
              unit={unit}
              error={errors.quantity?.message}
            />
            {operation === 'adjust' ? null : (
              <View style={styles.wrap}>
                {QUICK_AMOUNTS.map(option => (
                  <Chip key={option} label={option} selected={option === value} onPress={() => onChange(option)} />
                ))}
              </View>
            )}
          </View>
        )}
      />
      {noteOpen ? (
        <Controller
          control={control}
          name="note"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('operation.note')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              multiline
              error={errors.note?.message}
            />
          )}
        />
      ) : (
        <Button label={t('operation.addNote')} variant="secondary" onPress={() => setNoteOpen(true)} />
      )}
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  const { colors, space, radius, borders, typography } = theme;
  return {
    ...makeScreenStyles(theme),
    ...StyleSheet.create({
      step: { ...typography.label, color: colors.ink3 },
      grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
      goods: {
        flexBasis: '45%',
        flexGrow: 1,
        alignItems: 'center',
        gap: space[2],
        padding: space[3],
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: borders.hairline,
        borderColor: colors.line,
      },
      goodsName: { ...typography.title, color: colors.ink, textAlign: 'center' },
      chosenName: { ...typography.title, color: colors.ink },
      summary: { gap: space[2] },
      chosen: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        padding: space[3],
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: borders.hairline,
        borderColor: colors.line,
      },
      sentence: { ...typography.bodyLg, color: colors.ink, textAlign: 'center' },
      saved: { alignItems: 'center', gap: space[3], paddingVertical: space[8] },
      error: { ...typography.caption, color: colors.status.danger.ink },
    }),
  };
}
