// Shared farm form used by "Add farm" and "Edit farm", with zod validation.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, LocationPicker, ScreenScaffold, StickyActionBar, TextField } from '../../common/components';
import { COUNTRY } from '../../common/constants/locations';
import { useUnits } from '../../common/reference-data';
import { areaUnitLabel, isValidArea, parseArea } from '../constants/forms';
import { useFarmerText, type FarmerText } from '../i18n/translations';
import type { Farm } from '../types/farmer';
import { ChoiceField } from './ChoiceField';

/** Validation rules: a name is required, area is a number, and an area needs a unit. Built at render time with the
 * translate function, so the messages are in the language of that moment (D21). */
function makeFarmSchema(t: FarmerText) {
  return z
    .object({
      name: z.string().trim().min(2, t('farmForm.nameRequired')),
      area: z.string().refine(isValidArea, t('form.areaInvalid')),
      landUnit: z.string(),
      notes: z.string(),
      province: z.string().nullable(),
      city: z.string().nullable(),
    })
    .refine(values => values.area.trim() === '' || values.landUnit !== '', { path: ['landUnit'], message: t('farmForm.unitRequired') });
}

export type FarmFormValues = z.infer<ReturnType<typeof makeFarmSchema>>;

// Starting values for a new, empty farm.
const EMPTY_FARM: FarmFormValues = { name: '', area: '', landUnit: '', notes: '', province: null, city: null };

// Turns a saved farm from the API into form values for editing.
export function farmToFormValues(farm: Farm): FarmFormValues {
  return {
    name: farm.name,
    area: farm.area !== null ? String(farm.area) : '',
    landUnit: farm.land_unit ?? '',
    notes: farm.notes ?? '',
    province: farm.location?.province ?? null,
    city: farm.location?.city ?? null,
  };
}

/** The request body for a saved form. The country is always Pakistan (the picker has no country field) and is stored
 * whenever a place is given. */
export function farmInputFromValues(values: FarmFormValues) {
  const hasPlace = values.province !== null || values.city !== null;
  return {
    name: values.name.trim(),
    area: parseArea(values.area),
    landUnit: values.landUnit || null,
    notes: values.notes.trim() || null,
    country: hasPlace ? COUNTRY : null,
    province: values.province,
    city: values.city,
  };
}

// Props for FarmForm: starting values, button label, busy flag and the save handler.
interface FarmFormProps {
  initial?: FarmFormValues;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (values: FarmFormValues) => Promise<unknown> | void;
  /** Below the fields: Cancel, or a destructive entry point that opens a confirm sheet. */
  extra?: React.ReactNode;
}

/** The farm's fields, for adding a farm and for editing one (FA-22): a province to choose, an area typed as a number with
 * its unit as chips, and the optional ones marked. The Save button is pinned above the keyboard (FA-13). */
export function FarmForm({ initial = EMPTY_FARM, submitLabel, submitting, onSubmit, extra }: FarmFormProps) {
  const t = useFarmerText();
  const { data: units = [] } = useUnits();
  const unitOptions = useMemo(
    () => units.filter(u => u.applies_to === 'area').map(u => ({ value: u.code, label: areaUnitLabel(u.code, u.label, t) })),
    [units, t],
  );
  const schema = useMemo(() => makeFarmSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FarmFormValues>({ resolver: zodResolver(schema), defaultValues: initial });

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar>
          <Button label={submitLabel} size="lg" loading={submitting} onPress={handleSubmit(onSubmit)} />
        </StickyActionBar>
      }
    >
      <Controller
        control={control}
        name="name"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label={t('farmForm.name')} value={value} onChangeText={onChange} onBlur={onBlur} error={errors.name?.message} />
        )}
      />

      <Controller
        control={control}
        name="province"
        render={({ field: province }) => (
          <Controller
            control={control}
            name="city"
            render={({ field: city }) => (
              <LocationPicker
                province={province.value}
                city={city.value}
                onProvinceChange={province.onChange}
                onCityChange={city.onChange}
              />
            )}
          />
        )}
      />

      <Controller
        control={control}
        name="area"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('farmForm.area')}
            optional
            numeric
            keyboardType="decimal-pad"
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.area?.message}
          />
        )}
      />

      {unitOptions.length > 0 ? (
        <Controller
          control={control}
          name="landUnit"
          render={({ field: { onChange, value } }) => (
            <ChoiceField
              label={t('farmForm.unit')}
              options={unitOptions}
              value={value}
              onChange={onChange}
              helper={t('farmForm.unitHelper')}
              error={errors.landUnit?.message}
            />
          )}
        />
      ) : null}

      <Controller
        control={control}
        name="notes"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label={t('form.notes')} optional value={value} onChangeText={onChange} onBlur={onBlur} multiline numberOfLines={3} />
        )}
      />

      {extra}
    </ScreenScaffold>
  );
}
