// Inventory: form to create or edit a draft purchase and its lines.
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Plus, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { ScrollView, Text, View } from 'react-native';
import { z } from 'zod';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ScreenState,
  SelectField,
  TextField,
  useToast,
} from '../../common/components';
import { useTheme } from '../../theme';
import {
  cappedText,
  optionalNumber,
  positiveNumber,
  TEXT_LIMITS,
  toNumberOrNull,
  toTextOrNull,
} from '../components/formValues';
import { localIsoDate } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { useEntryKey } from '../hooks/entryKey';
import {
  inventoryErrorMessage,
  writeErrorMessage,
  writeErrorTitle,
} from '../hooks/errors';
import {
  useProducts,
  usePurchase,
  useSavePurchase,
  useSuppliers,
} from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import {
  INVENTORY_ROUTES,
  type InventoryScreenProps,
} from '../types/navigation';

// Picker value that means no supplier.
const NO_SUPPLIER = 'none';

// Validation rules for the purchase form and each of its lines, built from the translate function so the messages are in
// the language shown (D21).
function makeSchema(t: InventoryText) {
  const lineSchema = z.object({
    productId: z.string().min(1, t('purchaseForm.chooseProduct')),
    locationId: z.string().min(1, t('purchaseForm.chooseDestination')),
    quantity: positiveNumber(t),
    unitCost: optionalNumber(t),
  });
  return z.object({
    supplierId: z.string(),
    reference: cappedText(t, TEXT_LIMITS.reference),
    notes: cappedText(t, TEXT_LIMITS.text),
    lines: z.array(lineSchema).min(1, t('purchaseForm.atLeastOneLine')),
  });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** A new purchase saved as a draft, or an edit of a draft: nothing reaches stock until it is received
 * (receive_purchase, one transaction). Saving an edit replaces every line (replace_purchase_items). */
export function PurchaseFormScreen({
  route,
  navigation,
}: InventoryScreenProps<typeof INVENTORY_ROUTES.PurchaseForm>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const purchaseId = route.params?.purchaseId;
  const existing = usePurchase(purchaseId);
  const suppliers = useSuppliers();
  const products = useProducts();
  const { workLocation: location, locations } = useSelectedLocation();
  const save = useSavePurchase();
  // A new purchase is sent with one key for this entry, kept until a confirmed save (F2).
  const { key, renew } = useEntryKey();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = useMemo(() => makeSchema(t), [t]);

  const emptyLine = {
    productId: '',
    locationId: location?.id ?? '',
    quantity: '',
    unitCost: '',
  };
  const {
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      supplierId: NO_SUPPLIER,
      reference: '',
      notes: '',
      lines: [emptyLine],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  // The locations load after the form when the cache is cold: a new line that has no location yet starts from the app
  // bar's once it is known (without this the first line asked "Choose where it goes" on a fresh start).
  useEffect(() => {
    if (!location || purchaseId) return;
    getValues('lines').forEach((line, index) => {
      if (!line.locationId) setValue(`lines.${index}.locationId`, location.id);
    });
  }, [location, purchaseId, getValues, setValue]);

  // An edit starts from the draft's first copy; a background refetch must not overwrite what the dealer is typing.
  const filled = useRef(false);
  const purchase = existing.data;
  useEffect(() => {
    if (!purchase || filled.current) return;
    filled.current = true;
    reset({
      supplierId: purchase.supplier_id ?? NO_SUPPLIER,
      reference: purchase.reference ?? '',
      notes: purchase.notes ?? '',
      lines: (purchase.items ?? []).map(item => ({
        productId: item.product_id,
        locationId: item.location_id,
        quantity: String(item.quantity),
        unitCost: item.unit_cost != null ? String(item.unit_cost) : '',
      })),
    });
  }, [purchase, reset]);

  // Supplier choices for the picker.
  const supplierOptions = useMemo(
    () => [
      { id: NO_SUPPLIER, label: t('purchaseForm.noSupplier') },
      ...(suppliers.data ?? [])
        .filter(item => item.is_active)
        .map(item => ({ id: item.id, label: item.name })),
    ],
    [suppliers.data, t],
  );
  // Product choices for each line.
  const productOptions = useMemo(
    () =>
      (products.data ?? [])
        .filter(item => item.is_active)
        .map(item => ({ id: item.id, label: `${item.name} (${item.sku})` })),
    [products.data],
  );
  // Location choices for each line.
  const locationOptions = useMemo(
    () => locations.map(item => ({ id: item.id, label: item.name })),
    [locations],
  );

  // Saves the draft purchase (create or update).
  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    const input = {
      supplier_id: values.supplierId === NO_SUPPLIER ? null : values.supplierId,
      reference: toTextOrNull(values.reference),
      notes: toTextOrNull(values.notes),
      items: values.lines.map(line => ({
        product_id: line.productId,
        location_id: line.locationId,
        quantity: Number(line.quantity),
        unit_cost: toNumberOrNull(line.unitCost),
      })),
    };
    try {
      if (purchaseId) {
        await save.mutateAsync({ id: purchaseId, input });
        toast.success(t('purchaseForm.saved'));
        navigation.goBack();
      } else {
        // Dated by the phone's own day: the server's default is the UTC day, a day early before 05:00 in Pakistan.
        const created = await save.mutateAsync({ input: { ...input, purchased_on: localIsoDate() }, key });
        renew();
        toast.success(t('purchaseForm.savedDraft'));
        navigation.replace(INVENTORY_ROUTES.PurchaseDetail, {
          purchaseId: created.id,
        });
      }
    } catch (err) {
      setFormError(
        purchaseId ? inventoryErrorMessage(err) : writeErrorMessage(err),
      );
    }
  };

  if (purchaseId && !purchase) {
    return (
      <View style={styles.screen}>
        <ScreenState
          query={existing}
          errorTitle={t('purchaseForm.error')}
        />
      </View>
    );
  }

  // Received or cancelled since the dealer opened it: the server would refuse the edit (409), so the form is not shown.
  if (purchase && purchase.status !== 'draft') {
    return (
      <View style={styles.screen}>
        <EmptyState
          icon={Lock}
          title={t(purchase.status === 'cancelled' ? 'purchaseForm.cancelledTitle' : 'purchaseForm.receivedTitle')}
          description={t('purchaseForm.draftOnly')}
          actionLabel={t('purchaseForm.back')}
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Controller
        control={control}
        name="supplierId"
        render={({ field: { onChange, value } }) => (
          <SelectField
            label={t('purchaseForm.supplier')}
            value={value}
            options={supplierOptions}
            onSelect={onChange}
            loading={suppliers.isPending}
          />
        )}
      />
      <Controller
        control={control}
        name="reference"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('purchaseForm.reference')}
            optional
            helper={t('purchaseForm.referenceHelp')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.reference?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('shared.notes')}
            optional
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            error={errors.notes?.message}
          />
        )}
      />

      <Section title={t('purchaseForm.lines')}>
        {fields.map((field, index) => (
          <Card key={field.id} style={styles.actions}>
            <View style={styles.row}>
              <Text
                style={[styles.overline, styles.grow]}
              >{t('purchaseForm.line', { line: index + 1 })}</Text>
              {fields.length > 1 ? (
                <Button
                  label={t('purchaseForm.removeLine', { line: index + 1 })}
                  variant="quiet"
                  size="sm"
                  icon={Trash2}
                  onPress={() => remove(index)}
                />
              ) : null}
            </View>
            <Controller
              control={control}
              name={`lines.${index}.productId`}
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label={t('purchaseForm.product')}
                  placeholder={t('purchaseForm.chooseProduct')}
                  value={value || null}
                  options={productOptions}
                  onSelect={onChange}
                  loading={products.isPending}
                  error={errors.lines?.[index]?.productId?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`lines.${index}.locationId`}
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label={t('purchaseForm.receiveInto')}
                  value={value || null}
                  options={locationOptions}
                  onSelect={onChange}
                  searchable={false}
                  error={errors.lines?.[index]?.locationId?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`lines.${index}.quantity`}
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label={t('purchaseForm.quantity')}
                  numeric
                  keyboardType="decimal-pad"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.lines?.[index]?.quantity?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`lines.${index}.unitCost`}
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label={t('purchaseForm.unitCost')}
                  optional
                  prefix="Rs"
                  numeric
                  keyboardType="decimal-pad"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.lines?.[index]?.unitCost?.message}
                />
              )}
            />
          </Card>
        ))}
        {errors.lines?.message ? (
          <Text style={styles.caption}>{errors.lines.message}</Text>
        ) : null}
        <Button
          label={t('purchaseForm.addLine')}
          variant="secondary"
          icon={Plus}
          onPress={() => append(emptyLine)}
        />
      </Section>

      {formError ? (
        <Banner tone="danger" title={writeErrorTitle(formError)}>
          {formError}
        </Banner>
      ) : null}
      <Button
        label={t(purchaseId ? 'shared.saveChanges' : 'purchaseForm.saveDraft')}
        loading={save.isPending}
        onPress={handleSubmit(onSubmit)}
      />
    </ScrollView>
  );
}
