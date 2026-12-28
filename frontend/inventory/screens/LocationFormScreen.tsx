// Inventory: form to add or edit a stock location.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView, Switch, Text, View } from 'react-native';
import { z } from 'zod';
import { Banner, Button, StickyActionBar, ScreenState, SelectField, TextField, useToast } from '../../common/components';
import { useRoleAccent, useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { cappedText, TEXT_LIMITS, toNumberOrNull, toTextOrNull } from '../components/formValues';
import { makeScreenStyles } from '../components/screenStyles';
import { inventoryErrorMessage } from '../hooks/errors';
import { useLocations, useRemoveLocation, useSaveLocation } from '../hooks/inventory';
import { type InventoryText, useInventoryText } from '../i18n/translations';
import { LOCATION_KINDS } from '../types/inventory';
import type { INVENTORY_ROUTES, InventoryScreenProps } from '../types/navigation';

// Validation rules for the form, built from the translate function so the messages are in the language shown (D21).
function makeSchema(t: InventoryText) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t('locationForm.nameRequired'))
      .max(TEXT_LIMITS.name, t('form.tooLong', { max: TEXT_LIMITS.name })),
    kind: z.enum(['shop', 'godown', 'shelf', 'other']),
    address: cappedText(t, TEXT_LIMITS.address),
    // The limits of the columns (backend/app/inventory/schemas.py).
    city: cappedText(t, 80),
    keeperName: cappedText(t, 120),
    keeperPhone: cappedText(t, 30),
    capacity: z
      .string()
      .trim()
      .refine(text => text === '' || Number(text) > 0, t('locationForm.capacityInvalid')),
    isDefault: z.boolean(),
  });
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

/** Adds a location or edits one. Making a location the default moves the marketplace's stock source to it (D8); the
 * default location itself cannot be removed or deactivated (the server refuses it too). */
export function LocationFormScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.LocationForm>) {
  const t = useInventoryText();
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const locationId = route.params?.locationId;
  const locations = useLocations();
  const location = locationId ? locations.data?.find(item => item.id === locationId) : undefined;
  const save = useSaveLocation();
  const remove = useRemoveLocation();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const schema = useMemo(() => makeSchema(t), [t]);
  // Location kind choices (shop, godown, shelf, other).
  const kindOptions = useMemo(() => LOCATION_KINDS.map(kind => ({ id: kind, label: t(`locationKind.${kind}`) })), [t]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', kind: 'godown', address: '', city: '', keeperName: '', keeperPhone: '', capacity: '', isDefault: false },
  });

  const filled = useRef(false);
  useEffect(() => {
    if (!location || filled.current) return;
    filled.current = true;
    reset({
      name: location.name,
      kind: location.kind,
      address: location.address ?? '',
      city: location.city ?? '',
      keeperName: location.keeper_name ?? '',
      keeperPhone: location.keeper_phone ?? '',
      capacity: location.capacity ? String(location.capacity) : '',
      isDefault: location.is_default,
    });
  }, [location, reset]);

  // Saves the location (create or update) and goes back.
  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    const input = {
      name: values.name.trim(),
      kind: values.kind,
      address: toTextOrNull(values.address),
      city: toTextOrNull(values.city),
      keeper_name: toTextOrNull(values.keeperName),
      keeper_phone: toTextOrNull(values.keeperPhone),
      capacity: toNumberOrNull(values.capacity),
      // Only ever sent to make a location the default; the default moves away by choosing another one.
      ...(values.isDefault && !location?.is_default ? { is_default: true } : {}),
    };
    try {
      if (locationId) await save.mutateAsync({ id: locationId, input });
      else await save.mutateAsync({ input });
      toast.success(t('locationForm.saved'));
      navigation.goBack();
    } catch (err) {
      setFormError(inventoryErrorMessage(err));
    }
  };

  // Removes the location (or deactivates it if it has stock or history).
  const onRemove = async () => {
    if (!locationId) return;
    setFormError(null);
    try {
      await remove.mutateAsync(locationId);
      setConfirmingRemove(false);
      toast.success(t('locationForm.removed'));
      navigation.goBack();
    } catch (err) {
      setConfirmingRemove(false);
      setFormError(inventoryErrorMessage(err));
    }
  };

  if (locationId && !location) {
    return (
      <View style={styles.screen}>
        {/* The record comes from the list: the list read failing is an error; a list that loaded without it means
            "not found". */}
        <ScreenState
          query={{ ...locations, data: location }}
          errorTitle={t('locationForm.error')}
          empty={{ title: t('locationForm.notFoundTitle'), description: t('locationForm.notFoundDescription') }}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('locationForm.name')} value={value} onChangeText={onChange} onBlur={onBlur} error={errors.name?.message} />
          )}
        />
        <Controller
          control={control}
          name="kind"
          render={({ field: { onChange, value } }) => (
            <SelectField label={t('locationForm.kind')} value={value} options={kindOptions} onSelect={onChange} searchable={false} />
          )}
        />
        <Controller
          control={control}
          name="address"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('locationForm.address')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              multiline
              error={errors.address?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="city"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('locationForm.city')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.city?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="keeperName"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('locationForm.keeperName')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.keeperName?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="keeperPhone"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('locationForm.keeperPhone')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              keyboardType="phone-pad"
              error={errors.keeperPhone?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="capacity"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('locationForm.capacity')}
              optional
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              keyboardType="decimal-pad"
              error={errors.capacity?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="isDefault"
          render={({ field: { onChange, value } }) => (
            <View style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.body}>{t('locationForm.defaultLocation')}</Text>
                <Text style={styles.caption}>
                  {location?.is_default
                    ? t('locationForm.defaultHelpCurrent')
                    : t('locationForm.defaultHelp')}
                </Text>
              </View>
              {/* Android: a Switch is found by role only with `accessible` and a label (AGENTS.md). */}
              <Switch
                accessible
                accessibilityLabel={t('locationForm.defaultLocation')}
                accessibilityRole="switch"
                accessibilityState={{ checked: value, disabled: !!location?.is_default }}
                value={value}
                onValueChange={onChange}
                disabled={location?.is_default}
                trackColor={{ true: accent.mark, false: theme.colors.lineStrong }}
              />
            </View>
          )}
        />
        {formError ? (
          <Banner tone="danger" title={t('shared.notSaved')}>
            {formError}
          </Banner>
        ) : null}
        {locationId && !location?.is_default ? (
          <Button label={t('locationForm.remove')} variant="danger" onPress={() => setConfirmingRemove(true)} />
        ) : null}
      <ConfirmSheet
        visible={confirmingRemove}
        title={t('locationForm.removeTitle')}
        message={t('locationForm.removeMessage')}
        confirmLabel={t('locationForm.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={onRemove}
        onClose={() => setConfirmingRemove(false)}
      />
    </ScrollView>
      <StickyActionBar>
        <Button label={t(locationId ? 'shared.saveChanges' : 'locationForm.add')} loading={save.isPending} onPress={handleSubmit(onSubmit)} />
      </StickyActionBar>
    </View>
  );
}
