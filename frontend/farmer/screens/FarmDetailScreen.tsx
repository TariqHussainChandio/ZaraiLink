// Farm detail screen: one farm's facts and crops, with edit and delete modes.
import { Pencil, Plus, Sprout } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Button,
  Card,
  ConfirmSheet,
  ListGroup,
  ListRow,
  QueryState,
  ScreenScaffold,
  useSnackbar,
} from '../../common/components';
import { HOME_ROUTES } from '../../common/constants/routes';
import { placeLabel } from '../../common/constants/locations';
import { useUnits } from '../../common/reference-data';
import type { HomeScreenProps } from '../../navigation/stacks/HomeNavigator';
import { type Theme, useTheme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { FarmForm, farmInputFromValues, farmToFormValues, type FarmFormValues } from '../components/FarmForm';
import { cropLabel, cropMeta, formatArea } from '../constants/forms';
import { useDeleteFarm, useFarm, useFarmCrops, useUpdateFarm } from '../hooks/farmer';
import { useFarmerText } from '../i18n/translations';

/** One farm (FA-21): where it is, how big, and the crops growing on it, with the next step ("Add crop") in reach. Editing
 * the farm is a second mode of this screen, so a tap on a farm no longer drops a person into a form. */
export function FarmDetailScreen({ route, navigation }: HomeScreenProps<'FarmDetail'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { farmId } = route.params;
  const t = useFarmerText();
  const snackbar = useSnackbar();
  const { data: units = [] } = useUnits();
  const farmQuery = useFarm(farmId);
  const cropsQuery = useFarmCrops(farmId);
  const updateFarm = useUpdateFarm(farmId);
  const removeFarm = useDeleteFarm();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const farm = farmQuery.data;
  const crops = cropsQuery.data;

  const reload = () => {
    farmQuery.refetch();
    cropsQuery.refetch();
  };
  const addCrop = () => navigation.navigate(HOME_ROUTES.AddCrop, { farmId });
  const openCrop = (cropId: string) => navigation.navigate(HOME_ROUTES.AddCrop, { farmId, cropId });

  // Saves the edited farm and leaves edit mode; shows the error on failure.
  const onSave = async (values: FarmFormValues) => {
    try {
      await updateFarm.mutateAsync(farmInputFromValues(values));
    } catch (err) {
      snackbar.show(t('farmDetail.saveFailed', { reason: errorMessage(err) }), undefined, 'error');
      return;
    }
    snackbar.show(t('farmDetail.updated'));
    setEditing(false);
  };

  // Deletes the farm after the farmer confirms, then goes back.
  const onDelete = async () => {
    await removeFarm.mutateAsync(farmId);
    snackbar.show(t('farmDetail.deleted'));
    navigation.goBack();
  };

  if (editing && farm) {
    return (
      <>
        <FarmForm
          initial={farmToFormValues(farm)}
          submitLabel={t('form.saveChanges')}
          submitting={updateFarm.isPending}
          onSubmit={onSave}
          extra={
            <View style={styles.editActions}>
              <Button label={t('farmDetail.cancel')} variant="quiet" onPress={() => setEditing(false)} />
              <Button label={t('farmDetail.delete')} variant="dangerQuiet" onPress={() => setConfirmingDelete(true)} />
            </View>
          }
        />
        <ConfirmSheet
          visible={confirmingDelete}
          onClose={() => setConfirmingDelete(false)}
          title={t('farmDetail.deleteTitle', { name: farm.name })}
          message={
            crops && crops.length > 0
              ? t('farmDetail.deleteWithCrops', { count: crops.length })
              : t('farmDetail.deleteNoCrops')
          }
          confirmLabel={t('farmDetail.deleteConfirm')}
          keepLabel={t('farmDetail.keep')}
          destructive
          onConfirm={onDelete}
        />
      </>
    );
  }

  // The typed city as typed, the province in the language shown (D21).
  const place = placeLabel({ city: farm?.location?.city, province: farm?.location?.province });
  const area = farm ? formatArea(farm.area, farm.land_unit, units, t) : null;

  return (
    <ScreenScaffold onRefresh={reload} refreshing={farmQuery.isRefetching && !farmQuery.isPending}>
      <QueryState query={farmQuery} failureTitle={t('farmDetail.loadFailed')}>
        {farm ? (
          <>
            <Card>
              <Text style={styles.farmName} accessibilityRole="header">
                {farm.name}
              </Text>
              <Text style={styles.fact}>{place || t('farmDetail.placeNotSet')}</Text>
              <Text style={styles.fact}>{area ? t('farmDetail.areaOfLand', { area }) : t('farmDetail.areaNotSet')}</Text>
              {farm.notes ? <Text style={styles.notes}>{farm.notes}</Text> : null}
            </Card>
            <Button label={t('farmDetail.edit')} variant="secondary" icon={Pencil} onPress={() => setEditing(true)} />
          </>
        ) : null}
      </QueryState>

      {farm ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('farmDetail.cropsTitle')}</Text>
          <QueryState
            query={cropsQuery}
            failureTitle={t('crops.loadFailed')}
            isEmpty={crops?.length === 0}
            empty={{
              icon: Sprout,
              title: t('crops.emptyTitle'),
              description: t('crops.emptyDescription'),
              actionLabel: t('crops.add'),
              onAction: addCrop,
            }}
          >
            {crops && crops.length > 0 ? (
              <>
                <ListGroup>
                  {crops.map(crop => (
                    <ListRow key={crop.id} title={crop.crop ? cropLabel(crop.crop.name) : t('crops.noCrop')} meta={cropMeta(crop, t)} onPress={() => openCrop(crop.id)} />
                  ))}
                </ListGroup>
                <Button label={t('crops.add')} variant="secondary" icon={Plus} onPress={addCrop} />
              </>
            ) : null}
          </QueryState>
        </View>
      ) : null}
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    farmName: { ...typography.titleLg, color: colors.ink },
    fact: { ...typography.body, color: colors.ink2, marginTop: space[1] },
    notes: { ...typography.body, color: colors.ink, marginTop: space[3] },
    section: { gap: space[3] },
    sectionTitle: { ...typography.title, color: colors.ink },
    editActions: { gap: space[2] },
  });
}
