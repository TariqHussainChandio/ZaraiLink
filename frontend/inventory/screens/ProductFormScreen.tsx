// Inventory: form to add or edit a product.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView, View } from 'react-native';
import { z } from 'zod';
import { Banner, Button, FormCard, ScreenState, SelectField, TextField, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { optionalNumber, TEXT_LIMITS, toNumberOrNull } from '../components/formValues';
import { makeScreenStyles } from '../components/screenStyles';
import { inventoryErrorMessage } from '../hooks/errors';
import { useProduct, useRemoveProduct, useSaveProduct } from '../hooks/inventory';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

// Validation rules for the form, built from the translate function so the messages are in the language shown (D21).
function makeSchema(t: InventoryText) {
  const tooLong = (max: number) => t('form.tooLong', { max });
  return z.object({
    name: z.string().trim().min(1, t('productForm.nameRequired')).max(TEXT_LIMITS.name, tooLong(TEXT_LIMITS.name)),
    sku: z.string().trim().min(1, t('productForm.skuRequired')).max(TEXT_LIMITS.name, tooLong(TEXT_LIMITS.name)),
    unit: z.string().trim().min(1, t('productForm.unitRequired')).max(TEXT_LIMITS.unit, tooLong(TEXT_LIMITS.unit)),
    costPrice: optionalNumber(t),
    sellingPrice: optionalNumber(t),
    reorderThreshold: optionalNumber(t),
    status: z.enum(['active', 'inactive']),
  });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** Adds a product or edits one. Stock is never typed here: it changes only through Stock In and the other operations,
 * so every quantity has a ledger line (SRDS §22). The reorder threshold is the product's own low-stock level (§24). */
export function ProductFormScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.ProductForm>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const productId = route.params?.productId;
  const result = useProduct(productId);
  const { data: product } = result;
  const save = useSaveProduct();
  const remove = useRemoveProduct();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const schema = useMemo(() => makeSchema(t), [t]);
  // Active or inactive choices.
  const statusOptions = useMemo(
    () => [
      { id: 'active', label: t('shared.active') },
      { id: 'inactive', label: t('productForm.inactiveHidden') },
    ],
    [t],
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', sku: '', unit: 'unit', costPrice: '', sellingPrice: '', reorderThreshold: '', status: 'active' },
  });

  // Filled once from the first copy; a background refetch must not overwrite what the dealer is typing.
  const filled = useRef(false);
  useEffect(() => {
    if (!product || filled.current) return;
    filled.current = true;
    reset({
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      costPrice: product.cost_price != null ? String(product.cost_price) : '',
      sellingPrice: product.selling_price != null ? String(product.selling_price) : '',
      reorderThreshold: String(product.reorder_threshold),
      status: product.is_active ? 'active' : 'inactive',
    });
  }, [product, reset]);

  // Saves the product (create or update) and goes back.
  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    const input = {
      name: values.name.trim(),
      sku: values.sku.trim(),
      unit: values.unit.trim(),
      cost_price: toNumberOrNull(values.costPrice),
      selling_price: toNumberOrNull(values.sellingPrice),
      reorder_threshold: toNumberOrNull(values.reorderThreshold) ?? 0,
      is_active: values.status === 'active',
    };
    try {
      const saved = productId ? await save.mutateAsync({ id: productId, input }) : await save.mutateAsync({ input });
      toast.success(t(productId ? 'productForm.saved' : 'productForm.added'));
      if (productId) navigation.goBack();
      else navigation.replace(INVENTORY_ROUTES.ProductDetail, { productId: saved.id });
    } catch (err) {
      setFormError(inventoryErrorMessage(err));
    }
  };

  // Removes the product after the dealer confirms.
  const onRemove = async () => {
    if (!productId) return;
    setFormError(null);
    try {
      await remove.mutateAsync(productId);
      setConfirmingRemove(false);
      toast.success(t('productForm.removed'));
      navigation.popToTop();
    } catch (err) {
      setConfirmingRemove(false);
      setFormError(inventoryErrorMessage(err));
    }
  };

  if (productId && !product) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('productForm.error')} />
      </View>
    );
  }

  return (
    // D20: the form is a centred card on the page, as sign-up is.
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, styles.centred]} keyboardShouldPersistTaps="handled">
      <FormCard>
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('productForm.name')} value={value} onChangeText={onChange} onBlur={onBlur} error={errors.name?.message} />
          )}
        />
        <Controller
          control={control}
          name="sku"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('productForm.sku')}
              helper={t('productForm.skuHelp')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              autoCapitalize="characters"
              error={errors.sku?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="unit"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('productForm.unit')} value={value} onChangeText={onChange} onBlur={onBlur} error={errors.unit?.message} />
          )}
        />
        <Controller
          control={control}
          name="costPrice"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('productForm.costPrice')}
              optional
              prefix="Rs"
              numeric
              keyboardType="decimal-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              helper={t('productForm.costHelp')}
              error={errors.costPrice?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="sellingPrice"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('productForm.sellingPrice')}
              optional
              prefix="Rs"
              numeric
              keyboardType="decimal-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.sellingPrice?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="reorderThreshold"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('productForm.reorderThreshold')}
              optional
              numeric
              keyboardType="decimal-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              helper={t('productForm.reorderHelp')}
              error={errors.reorderThreshold?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="status"
          render={({ field: { onChange, value } }) => (
            <SelectField label={t('shared.status')} value={value} options={statusOptions} onSelect={onChange} searchable={false} />
          )}
        />
        {formError ? (
          <Banner tone="danger" title={t('shared.notSaved')}>
            {formError}
          </Banner>
        ) : null}
        <Button label={t(productId ? 'shared.saveChanges' : 'productForm.add')} loading={save.isPending} onPress={handleSubmit(onSubmit)} />
        {productId ? (
          <Button label={t('productForm.remove')} variant="danger" onPress={() => setConfirmingRemove(true)} />
        ) : null}
      </FormCard>
      <ConfirmSheet
        visible={confirmingRemove}
        title={t('productForm.removeTitle')}
        message={t('productForm.removeMessage')}
        confirmLabel={t('productForm.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={onRemove}
        onClose={() => setConfirmingRemove(false)}
      />
    </ScrollView>
  );
}
