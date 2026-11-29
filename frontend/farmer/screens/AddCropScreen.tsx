// Add Crop / Edit Crop screen: the form for one crop on a farm, with remove.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Button,
  ConfirmSheet,
  QueryState,
  ScreenScaffold,
  SelectField,
  StickyActionBar,
  TextField,
  useSnackbar,
} from '../../common/components';
import { useCrops } from '../../common/marketplace';
import { useUnits } from '../../common/reference-data';
import type { HomeScreenProps } from '../../navigation/stacks/HomeNavigator';
import { errorMessage } from '../../utils/errorMessage';
import { ChoiceField } from '../components/ChoiceField';
import { areaUnitLabel, cropLabel, growthStageOptions, isValidArea, isValidDate, parseArea } from '../constants/forms';
import { useDeleteFarmCrop, useFarm, useFarmCrop, useSaveFarmCrop } from '../hooks/farmer';
import { useFarmerText, type FarmerText } from '../i18n/translations';
import type { FarmCropWithCrop } from '../types/farmer';

/** Validation rules for the crop form, built at render time with the translate function so the messages follow the
 * language (D21). */
function makeCropSchema(t: FarmerText) {
  const dateMessage = t('form.dateInvalid');
  return (
    z
      .object({
        cropId: z.string().min(1, t('cropForm.cropRequired')),
        variety: z.string(),
        plantingDate: z.string().refine(isValidDate, dateMessage),
        expectedHarvestDate: z.string().refine(isValidDate, dateMessage),
        area: z.string().refine(isValidArea, t('form.areaInvalid')),
        growthStage: z.string(),
        notes: z.string(),
      })
      // Both dates are year-month-day text, so comparing the text compares the days.
      .refine(v => !v.plantingDate.trim() || !v.expectedHarvestDate.trim() || v.expectedHarvestDate >= v.plantingDate, {
        path: ['expectedHarvestDate'],
        message: t('cropForm.harvestBeforePlanting'),
      })
  );
}

type CropFormValues = z.infer<ReturnType<typeof makeCropSchema>>;

// Starting values for a new crop.
const EMPTY_CROP: CropFormValues = {
  cropId: '',
  variety: '',
  plantingDate: '',
  expectedHarvestDate: '',
  area: '',
  growthStage: '',
  notes: '',
};

// Turns a saved crop from the API into form values for editing.
function cropToFormValues(crop: FarmCropWithCrop): CropFormValues {
  return {
    cropId: crop.crop_id ?? '',
    variety: crop.variety ?? '',
    plantingDate: crop.planting_date ?? '',
    expectedHarvestDate: crop.expected_harvest_date ?? '',
    area: crop.area !== null ? String(crop.area) : '',
    growthStage: crop.growth_stage ?? '',
    notes: crop.notes ?? '',
  };
}

/** Adds a crop to a farm, or edits one (FA-22): the crop is required, the rest are marked optional, the stage is chosen
 * from chips and the area is a number. Dates are typed with their format shown, until the native picker is allowed. */
export function AddCropScreen({ route, navigation }: HomeScreenProps<'AddCrop'>) {
  const { farmId, cropId } = route.params;
  const t = useFarmerText();
  const cropQuery = useFarmCrop(cropId);

  if (cropId && !cropQuery.data) {
    return (
      <ScreenScaffold>
        <QueryState query={cropQuery} failureTitle={t('cropForm.loadFailed')}>
          {null}
        </QueryState>
      </ScreenScaffold>
    );
  }
  return (
    <CropForm
      farmId={farmId}
      cropId={cropId}
      initial={cropQuery.data ? cropToFormValues(cropQuery.data) : EMPTY_CROP}
      goBack={navigation.goBack}
    />
  );
}

// Props for the inner crop form.
interface CropFormProps {
  farmId: string;
  cropId?: string;
  initial: CropFormValues;
  goBack: () => void;
}

// The crop form itself: fields, save button and the remove confirm sheet.
function CropForm({ farmId, cropId, initial, goBack }: CropFormProps) {
  const isEditing = Boolean(cropId);
  const t = useFarmerText();
  const snackbar = useSnackbar();
  const { data: crops = [] } = useCrops();
  const { data: units = [] } = useUnits();
  const { data: farm } = useFarm(farmId);
  const saveCrop = useSaveFarmCrop(farmId);
  const removeCrop = useDeleteFarmCrop();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const schema = useMemo(() => makeCropSchema(t), [t]);
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<CropFormValues>({ resolver: zodResolver(schema), defaultValues: initial });

  const stageOptions = useMemo(() => growthStageOptions(initial.growthStage, t), [initial.growthStage, t]);
  // A crop's area is in its farm's unit; the form says so instead of asking for a second unit.
  const farmUnitRecord = units.find(u => u.code === farm?.land_unit);
  const farmUnit = farmUnitRecord ? areaUnitLabel(farmUnitRecord.code, farmUnitRecord.label, t) : (farm?.land_unit ?? undefined);
  const chosenCropName = crops.find(c => c.id === watch('cropId'))?.name;
  const chosenCrop = chosenCropName ? cropLabel(chosenCropName) : undefined;

  // Saves the crop, shows a message, and goes back; shows the error on failure.
  const onSubmit = async (values: CropFormValues) => {
    try {
      await saveCrop.mutateAsync({
        cropId,
        input: {
          cropId: values.cropId,
          variety: values.variety.trim() || null,
          plantingDate: values.plantingDate.trim() || null,
          area: parseArea(values.area),
          expectedHarvestDate: values.expectedHarvestDate.trim() || null,
          growthStage: values.growthStage || null,
          notes: values.notes.trim() || null,
        },
      });
    } catch (err) {
      snackbar.show(t('cropForm.saveFailed', { reason: errorMessage(err) }));
      return;
    }
    snackbar.show(isEditing ? t('cropForm.updated') : t('cropForm.added'));
    goBack();
  };

  // Deletes the crop after the farmer confirms, then goes back.
  const onRemove = async () => {
    if (!cropId) return;
    await removeCrop.mutateAsync(cropId);
    snackbar.show(t('cropForm.removed'));
    goBack();
  };

  return (
    <>
      <ScreenScaffold
        footer={
          <StickyActionBar>
            <Button label={isEditing ? t('form.saveChanges') : t('crops.add')} size="lg" loading={saveCrop.isPending} onPress={handleSubmit(onSubmit)} />
          </StickyActionBar>
        }
      >
        <Controller
          control={control}
          name="cropId"
          render={({ field: { onChange, value } }) => (
            <SelectField
              label={t('cropForm.crop')}
              placeholder={t('cropForm.cropPlaceholder')}
              value={value || null}
              options={crops.map(c => ({ id: c.id, label: cropLabel(c.name) }))}
              onSelect={onChange}
              error={errors.cropId?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="variety"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('cropForm.variety')} optional value={value} onChangeText={onChange} onBlur={onBlur} />
          )}
        />

        <Controller
          control={control}
          name="plantingDate"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('cropForm.plantingDate')}
              optional
              placeholder="2026-03-14"
              helper={t('form.dateHelper')}
              keyboardType="numbers-and-punctuation"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.plantingDate?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="expectedHarvestDate"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('cropForm.harvestDate')}
              optional
              placeholder="2026-08-20"
              helper={t('form.dateHelper')}
              keyboardType="numbers-and-punctuation"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.expectedHarvestDate?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="area"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={chosenCrop ? t('cropForm.areaOf', { crop: chosenCrop }) : t('cropForm.area')}
              optional
              numeric
              keyboardType="decimal-pad"
              suffix={farmUnit}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.area?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="growthStage"
          render={({ field: { onChange, value } }) => (
            <ChoiceField label={t('cropForm.growthStage')} optional options={stageOptions} value={value} onChange={onChange} />
          )}
        />

        <Controller
          control={control}
          name="notes"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('form.notes')} optional value={value} onChangeText={onChange} onBlur={onBlur} multiline numberOfLines={3} />
          )}
        />

        {isEditing ? <Button label={t('cropForm.remove')} variant="dangerQuiet" onPress={() => setConfirmingRemove(true)} /> : null}
      </ScreenScaffold>

      <ConfirmSheet
        visible={confirmingRemove}
        onClose={() => setConfirmingRemove(false)}
        title={chosenCrop ? t('cropForm.removeTitleNamed', { crop: chosenCrop }) : t('cropForm.removeTitle')}
        message={t('cropForm.removeMessage')}
        confirmLabel={t('cropForm.removeConfirm')}
        keepLabel={t('cropForm.keep')}
        destructive
        onConfirm={onRemove}
      />
    </>
  );
}
