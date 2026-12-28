// Add Farm screen: shows the farm form and creates the farm.
import React from 'react';
import { useSnackbar } from '../../common/components';
import type { HomeScreenProps } from '../../navigation/stacks/HomeNavigator';
import { errorMessage } from '../../utils/errorMessage';
import { FarmForm, farmInputFromValues, type FarmFormValues } from '../components/FarmForm';
import { useCreateFarm } from '../hooks/farmer';
import { useFarmerText } from '../i18n/translations';

// Creates a new farm from the form, then returns to the farm list.
export function CreateFarmScreen({ navigation }: HomeScreenProps<'CreateFarm'>) {
  const t = useFarmerText();
  const createFarm = useCreateFarm();
  const snackbar = useSnackbar();

  const onSubmit = async (values: FarmFormValues) => {
    try {
      await createFarm.mutateAsync(farmInputFromValues(values));
    } catch (error) {
      snackbar.show(t('createFarm.failed', { reason: errorMessage(error) }), undefined, 'error');
      return;
    }
    snackbar.show(t('createFarm.added'));
    navigation.goBack();
  };

  return <FarmForm submitLabel={t('createFarm.submit')} submitting={createFarm.isPending} onSubmit={onSubmit} />;
}
