// Inventory: one form for Stock In, Stock Out, Adjustment and Transfer.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ScrollView, Text, View } from 'react-native';
import { z } from 'zod';
import {
  Banner,
  Button,
  Chip,
  SelectField,
  TextField,
  useToast,
} from '../../common/components';
import { hapticSuccess } from '../../utils/haptics';
import { useTheme } from '../../theme';
import { formatQuantity } from '../components/format';
import {
  cappedText,
  positiveNumber,
  TEXT_LIMITS,
} from '../components/formValues';
import { makeScreenStyles } from '../components/screenStyles';
import { QuantityStepper } from '../components/QuantityStepper';
import { useEntryKey } from '../hooks/entryKey';
import { writeErrorMessage, writeErrorTitle } from '../hooks/errors';
import {
  useAdjustment,
  useProduct,
  useProducts,
  useStockIn,
  useStockOut,
  useTransfer,
} from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import type { StockOperation } from '../types/inventory';
import {
  INVENTORY_ROUTES,
  type InventoryScreenProps,
} from '../types/navigation';

/** Why stock left, as the dealer thinks of it. Own use is recorded as OTHER with the words "Own use" (SRDS §22). */
type OutReason = 'LOCAL_SALE' | 'DAMAGE' | 'EXPIRY' | 'OWN_USE' | 'OTHER';

// Why stock left, in the order the chips show them; each one's words are `operation.outReasons.<reason>` (D21).
const OUT_REASONS: readonly OutReason[] = ['LOCAL_SALE', 'DAMAGE', 'EXPIRY', 'OWN_USE', 'OTHER'];

// An adjustment adds stock or removes it; the words are `operation.directions.<direction>`.
const DIRECTIONS: readonly ('in' | 'out')[] = ['in', 'out'];

/** The words a dealer's own use is recorded with. They are stored in the movement's reason, so they stay in English
 * whatever the app's language: the ledger, its reports and the CSV export read the same for every viewer (D21). */
const OWN_USE = 'Own use';

// Builds the validation rules for the chosen operation.
function makeSchema(operation: StockOperation, t: InventoryText) {
  return z
    .object({
      productId: z.string().min(1, t('operation.chooseProduct')),
      locationId: z.string().min(1, t('operation.chooseLocation')),
      toLocationId: z.string(),
      quantity: positiveNumber(t),
      outReason: z.enum(['LOCAL_SALE', 'DAMAGE', 'EXPIRY', 'OWN_USE', 'OTHER']),
      direction: z.enum(['in', 'out']),
      reason: cappedText(t, TEXT_LIMITS.text),
    })
    .superRefine((values, ctx) => {
      if (operation === 'adjust' && values.reason.trim() === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['reason'],
          message: t('operation.reasonRequired'),
        });
      }
      if (operation === 'transfer') {
        if (!values.toLocationId)
          ctx.addIssue({
            code: 'custom',
            path: ['toLocationId'],
            message: t('operation.chooseDestination'),
          });
        else if (values.toLocationId === values.locationId) {
          ctx.addIssue({
            code: 'custom',
            path: ['toLocationId'],
            message: t('operation.chooseDifferent'),
          });
        }
      }
    });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** One form for each stock operation. The server applies it in one transaction with one ledger line (two for a
 * transfer) and refuses a quantity that would take a location below zero; that refusal is shown here, as sent. */
export function OperationScreen({
  route,
  navigation,
}: InventoryScreenProps<typeof INVENTORY_ROUTES.Operation>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { operation, productId: initialProductId } = route.params;
  const { location, locations } = useSelectedLocation();
  const products = useProducts();
  const schema = useMemo(() => makeSchema(operation, t), [operation, t]);
  // One Idempotency-Key for this entry, kept through retries and edits until a confirmed save (F2).
  const { key, renew } = useEntryKey();
  const stockIn = useStockIn();
  const stockOut = useStockOut();
  const adjustment = useAdjustment();
  const transfer = useTransfer();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      productId: initialProductId ?? '',
      locationId: location?.id ?? '',
      toLocationId: '',
      quantity: '',
      outReason: 'LOCAL_SALE',
      direction: 'in',
      reason: '',
    },
  });

  // The locations load after the form when the cache is cold: start from the app bar's location once it is known.
  useEffect(() => {
    if (location && !getValues('locationId'))
      setValue('locationId', location.id);
  }, [location, getValues, setValue]);

  const productId = useWatch({ control, name: 'productId' });
  const locationId = useWatch({ control, name: 'locationId' });
  const product = useProduct(productId || undefined);
  const available =
    product.data?.stock?.find(level => level.location_id === locationId)
      ?.quantity ?? 0;
  const unit = product.data?.unit;

  // Product choices for the picker.
  const productOptions = useMemo(
    () =>
      (products.data ?? [])
        .filter(item => item.is_active || item.id === initialProductId)
        .map(item => ({ id: item.id, label: `${item.name} (${item.sku})` })),
    [products.data, initialProductId],
  );
  // Location choices for the picker.
  const locationOptions = useMemo(
    () => locations.map(item => ({ id: item.id, label: item.name })),
    [locations],
  );

  // Sends the stock operation to the API and goes back on success.
  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const quantity = Number(values.quantity);
    const reason = values.reason.trim() || null;
    try {
      if (operation === 'in') {
        await stockIn.mutateAsync({
          key,
          input: {
            product_id: values.productId,
            location_id: values.locationId,
            quantity,
            reason,
          },
        });
      } else if (operation === 'out') {
        const ownUse = values.outReason === 'OWN_USE';
        await stockOut.mutateAsync({
          key,
          input: {
            product_id: values.productId,
            location_id: values.locationId,
            quantity,
            source: values.outReason === 'OWN_USE' ? 'OTHER' : values.outReason,
            reason: ownUse ? (reason ? `${OWN_USE}: ${reason}` : OWN_USE) : reason,
          },
        });
      } else if (operation === 'adjust') {
        await adjustment.mutateAsync({
          key,
          input: {
            product_id: values.productId,
            location_id: values.locationId,
            quantity,
            direction: values.direction,
            reason: values.reason.trim(),
          },
        });
      } else {
        await transfer.mutateAsync({
          key,
          input: {
            product_id: values.productId,
            from_location_id: values.locationId,
            to_location_id: values.toLocationId,
            quantity,
            reason,
          },
        });
      }
      renew();
      hapticSuccess();
      toast.success(t(`operation.saved.${operation}`));
      navigation.goBack();
    } catch (err) {
      setServerError(writeErrorMessage(err));
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.body}>{t(`operation.descriptions.${operation}`)}</Text>

      <Controller
        control={control}
        name="productId"
        render={({ field: { onChange, value } }) => (
          <SelectField
            label={t('operation.product')}
            placeholder={t('operation.chooseProduct')}
            value={value || null}
            options={productOptions}
            onSelect={onChange}
            loading={products.isPending}
            error={errors.productId?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="locationId"
        render={({ field: { onChange, value } }) => (
          <SelectField
            label={t(operation === 'transfer' ? 'operation.fromLocation' : 'operation.location')}
            value={value || null}
            options={locationOptions}
            onSelect={onChange}
            searchable={false}
            error={errors.locationId?.message}
          />
        )}
      />

      {operation === 'transfer' ? (
        <Controller
          control={control}
          name="toLocationId"
          render={({ field: { onChange, value } }) => (
            <SelectField
              label={t('operation.toLocation')}
              placeholder={t('operation.chooseDestination')}
              value={value || null}
              options={locationOptions.filter(
                option => option.id !== locationId,
              )}
              onSelect={onChange}
              searchable={false}
              error={errors.toLocationId?.message}
            />
          )}
        />
      ) : null}

      {productId && locationId ? (
        <Text
          style={styles.caption}
        >{t('operation.inStockHere', { quantity: formatQuantity(available, unit) })}</Text>
      ) : null}

      {operation === 'out' ? (
        <View style={styles.actions}>
          <Text style={styles.overline}>{t('operation.whyLeft')}</Text>
          <Controller
            control={control}
            name="outReason"
            // Five reasons do not fit one row on a phone; a scrolling row hid "Own use" at the edge and "Other" off screen
            // (B4 verification F8), so they wrap.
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

      {operation === 'adjust' ? (
        <View style={styles.actions}>
          <Text style={styles.overline}>{t('operation.direction')}</Text>
          <Controller
            control={control}
            name="direction"
            // Wrapped like the reasons: in a sideways row the labels were once clipped to "Add to" / "Take from" (A8).
            render={({ field: { onChange, value } }) => (
              <View style={styles.wrap}>
                {DIRECTIONS.map(option => (
                  <Chip
                    key={option}
                    label={t(`operation.directions.${option}`)}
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
          <QuantityStepper
            label={t('operation.quantity')}
            value={value}
            onChange={onChange}
            unit={unit}
            error={errors.quantity?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="reason"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t(operation === 'adjust' ? 'operation.reason' : 'operation.note')}
            optional={operation !== 'adjust'}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            error={errors.reason?.message}
          />
        )}
      />

      {serverError ? (
        <Banner tone="danger" title={writeErrorTitle(serverError)}>
          {serverError}
        </Banner>
      ) : null}

      <Button
        label={t(`operation.save.${operation}`)}
        loading={isSubmitting}
        onPress={handleSubmit(onSubmit)}
      />
    </ScrollView>
  );
}
