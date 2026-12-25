// Inventory: form to add or edit a supplier.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView, View } from 'react-native';
import { z } from 'zod';
import { Banner, Button, ScreenState, SelectField, TextField, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { cappedText, TEXT_LIMITS, toTextOrNull } from '../components/formValues';
import { makeScreenStyles } from '../components/screenStyles';
import { inventoryErrorMessage } from '../hooks/errors';
import { useRemoveSupplier, useSaveSupplier, useSuppliers } from '../hooks/inventory';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import type { INVENTORY_ROUTES, InventoryScreenProps } from '../types/navigation';

// Validation rules for the form, built from the translate function so the messages are in the language shown (D21).
function makeSchema(t: InventoryText) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, t('supplierForm.nameRequired'))
      .max(TEXT_LIMITS.name, t('form.tooLong', { max: TEXT_LIMITS.name })),
    contact: cappedText(t, TEXT_LIMITS.contact),
    productsSupplied: cappedText(t, TEXT_LIMITS.text),
    notes: cappedText(t, TEXT_LIMITS.text),
    status: z.enum(['active', 'inactive']),
  });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** Adds a supplier or edits one. */
export function SupplierFormScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.SupplierForm>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const supplierId = route.params?.supplierId;
  const suppliers = useSuppliers();
  const supplier = supplierId ? suppliers.data?.find(item => item.id === supplierId) : undefined;
  const save = useSaveSupplier();
  const remove = useRemoveSupplier();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const schema = useMemo(() => makeSchema(t), [t]);
  // Active or inactive choices.
  const statusOptions = useMemo(
    () => [
      { id: 'active', label: t('shared.active') },
      { id: 'inactive', label: t('shared.inactive') },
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
    defaultValues: { name: '', contact: '', productsSupplied: '', notes: '', status: 'active' },
  });

  const filled = useRef(false);
  useEffect(() => {
    if (!supplier || filled.current) return;
    filled.current = true;
    reset({
      name: supplier.name,
      contact: supplier.contact ?? '',
      productsSupplied: supplier.products_supplied ?? '',
      notes: supplier.notes ?? '',
      status: supplier.is_active ? 'active' : 'inactive',
    });
  }, [supplier, reset]);

  // Saves the supplier (create or update) and goes back.
  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    const input = {
      name: values.name.trim(),
      contact: toTextOrNull(values.contact),
      products_supplied: toTextOrNull(values.productsSupplied),
      notes: toTextOrNull(values.notes),
      is_active: values.status === 'active',
    };
    try {
      if (supplierId) await save.mutateAsync({ id: supplierId, input });
      else await save.mutateAsync({ input });
      toast.success(t('supplierForm.saved'));
      navigation.goBack();
    } catch (err) {
      setFormError(inventoryErrorMessage(err));
    }
  };

  // Removes the supplier after the dealer confirms.
  const onRemove = async () => {
    if (!supplierId) return;
    setFormError(null);
    try {
      await remove.mutateAsync(supplierId);
      setConfirmingRemove(false);
      toast.success(t('supplierForm.removed'));
      navigation.goBack();
    } catch (err) {
      setConfirmingRemove(false);
      setFormError(inventoryErrorMessage(err));
    }
  };

  if (supplierId && !supplier) {
    return (
      <View style={styles.screen}>
        {/* The record comes from the list: the list read failing is an error; a list that loaded without it means
            "not found". */}
        <ScreenState
          query={{ ...suppliers, data: supplier }}
          errorTitle={t('supplierForm.error')}
          empty={{ title: t('supplierForm.notFoundTitle'), description: t('supplierForm.notFoundDescription') }}
        />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Controller
        control={control}
        name="name"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('supplierForm.name')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.name?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="contact"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('supplierForm.contact')}
            optional
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            keyboardType="phone-pad"
            error={errors.contact?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="productsSupplied"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('supplierForm.productsSupplied')}
            optional
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            error={errors.productsSupplied?.message}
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
      <Button label={t(supplierId ? 'shared.saveChanges' : 'supplierForm.add')} loading={save.isPending} onPress={handleSubmit(onSubmit)} />
      {supplierId ? (
        <Button label={t('supplierForm.remove')} variant="danger" onPress={() => setConfirmingRemove(true)} />
      ) : null}
      <ConfirmSheet
        visible={confirmingRemove}
        title={t('supplierForm.removeTitle')}
        message={t('supplierForm.removeMessage')}
        confirmLabel={t('supplierForm.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={onRemove}
        onClose={() => setConfirmingRemove(false)}
      />
    </ScrollView>
  );
}
