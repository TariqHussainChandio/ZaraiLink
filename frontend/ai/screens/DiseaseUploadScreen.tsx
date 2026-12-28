// Scan Disease upload screen: choose the crop, take or pick a leaf photo, then check it.
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Focus, Leaf, Sun } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, ListGroup, ListRow, ListRowIcon, ScreenScaffold, SelectField, StickyActionBar, useSnackbar } from '../../common/components';
import { useCrops } from '../../common/marketplace';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { RoleScopeProvider, useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { pickFromLibrary, takePhoto, type PickedPhoto } from '../../utils/photoPicker';
import { LeafGuide } from '../components/LeafGuide';
import { useSupportedCrops } from '../hooks/disease';
import { navigateToConsultExpert } from './expertHandoff';
import { cropName, useAiText } from '../i18n/translations';

/** "tomato, potato and maize": the crops the scan checks, in a sentence, joined in the current language. */
function sentenceList(names: string[], t: ReturnType<typeof useAiText>): string {
  const lower = names.map(name => name.toLowerCase());
  if (lower.length < 2) return lower.join('');
  return t('upload.listJoin', { items: lower.slice(0, -1).join(t('upload.listSeparator')), last: lower[lower.length - 1] });
}

// Registered in the shared `HomeNavigator` (Buyer/Farmer/Dealer's Home stack), but farmer-only
// in practice — reached from the farmer's home and the Advisory tab's scan action. The app bar
// already says "Check a sick plant", so the body does not repeat it (FA-08).
// Lets the farmer pick a supported crop and a photo, then starts the check.
export function DiseaseUploadScreen() {
  const t = useAiText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const navigation = useNavigation<any>();
  const tabs = useAppTabNavigation();
  const snackbar = useSnackbar();
  const { data: supported = [], isPending: loadingCrops, isError: cropsFailed, refetch } = useSupportedCrops();
  const { data: crops = [] } = useCrops();
  const [cropKey, setCropKey] = useState<string | null>(null);
  const [image, setImage] = useState<PickedPhoto | null>(null);
  const [cameraRefused, setCameraRefused] = useState(false);

  const chosen = supported.find(crop => crop.key === cropKey) ?? null;
  // The shared crops table has a row for a few of the model's crops (tomato, potato, maize); the case links to it when it does.
  // The shared crops come back in the request language (C2), so a row matches on the model's name or on its name in
  // the language shown.
  const chosenName = chosen ? cropName(chosen) : null;
  const matchedCropId = chosen
    ? (crops.find(crop => [chosen.name.toLowerCase(), chosenName?.toLowerCase()].includes(crop.name.toLowerCase()))?.id ?? null)
    : null;

  // Opens the camera; if nothing comes back, checks whether the camera was refused.
  const onTakePhoto = async () => {
    try {
      const photos = await takePhoto();
      if (photos[0]) {
        setImage(photos[0]);
        setCameraRefused(false);
        return;
      }
      // An empty result is either backing out or a refusal; only a refusal needs the guidance below.
      const permission = await ImagePicker.getCameraPermissionsAsync();
      setCameraRefused(!permission.granted);
    } catch (error) {
      snackbar.show(errorMessage(error), undefined, 'error');
    }
  };

  // Lets the farmer pick one photo from the gallery.
  const onChooseFromGallery = async () => {
    try {
      const photos = await pickFromLibrary({ selectionLimit: 1 });
      if (photos[0]) setImage(photos[0]);
    } catch (error) {
      snackbar.show(errorMessage(error), undefined, 'error');
    }
  };

  // Sends the photo to an expert instead (for crops the model does not know).
  const askExpert = () => navigateToConsultExpert(tabs, { cropId: null, imageUrl: image?.uri ?? null });

  // Opens the processing screen with the photo and the chosen crop.
  const check = () => {
    if (!image?.uri || !chosen) return;
    navigation.navigate('DiseaseProcessing', {
      imageUri: image.uri,
      imageFileName: image.fileName ?? null,
      imageType: image.mimeType ?? null,
      cropId: matchedCropId,
      cropKey: chosen.key,
      cropName: chosenName,
    });
  };

  const footer = (
    <StickyActionBar>
      <View style={styles.actions}>
        {image ? (
          <>
            <Button label={t('upload.checkPhoto')} size="lg" onPress={check} disabled={!chosen} />
            <Button label={t('upload.differentPhoto')} variant="quiet" onPress={() => setImage(null)} />
          </>
        ) : (
          <>
            <Button label={t('upload.takePhoto')} size="lg" icon={Camera} onPress={onTakePhoto} />
            <Button label={t('upload.gallery')} variant="secondary" onPress={onChooseFromGallery} />
          </>
        )}
      </View>
    </StickyActionBar>
  );

  return (
    <RoleScopeProvider scope="ai">
      <ScreenScaffold footer={footer}>
        {cropsFailed ? (
          <Banner tone="warning" title={t('upload.cropsFailedTitle')} actionLabel={t('upload.tryAgain')} onAction={() => refetch()}>
            {t('upload.cropsFailedBody')}
          </Banner>
        ) : (
          <Banner tone="advisory" title={t('upload.suggestionTitle')} actionLabel={t('upload.otherCrops')} onAction={askExpert}>
            {supported.length > 0
              ? t('upload.weCanCheck', { crops: sentenceList(supported.map(cropName), t) })
              : t('upload.weCanCheckSome')}
          </Banner>
        )}

        {cameraRefused ? (
          <Banner tone="warning" title={t('upload.cameraOffTitle')} actionLabel={t('upload.openSettings')} onAction={() => Linking.openSettings()}>
            {t('upload.cameraOffBody')}
          </Banner>
        ) : null}

        <SelectField
          label={t('upload.whichCrop')}
          placeholder={t('upload.chooseCrop')}
          value={cropKey}
          options={supported.map(crop => ({ id: crop.key, label: cropName(crop) }))}
          onSelect={setCropKey}
          loading={loadingCrops}
        />

        {image?.uri ? (
          <View style={styles.previewBlock}>
            <Image
              source={{ uri: image.uri }}
              style={styles.preview}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('upload.photoLabel')}
              accessibilityIgnoresInvertColors
            />
            {!chosen ? <Text style={styles.hint}>{t('upload.chooseCropHint')}</Text> : null}
          </View>
        ) : (
          <>
          <LeafGuide />
          <ListGroup>
            <ListRow leading={<ListRowIcon icon={Sun} />} title={t('upload.daylight')} meta={t('upload.daylightMeta')} />
            <ListRow leading={<ListRowIcon icon={Leaf} />} title={t('upload.fillFrame')} meta={t('upload.fillFrameMeta')} />
            <ListRow leading={<ListRowIcon icon={Focus} />} title={t('upload.holdStill')} meta={t('upload.holdStillMeta')} />
          </ListGroup>
          </>
        )}
      </ScreenScaffold>
    </RoleScopeProvider>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, radius, typography, size }: Theme) {
  return StyleSheet.create({
    actions: { gap: space[2] },
    previewBlock: { gap: space[2] },
    preview: { width: '100%', height: size.photoHero, borderRadius: radius.md, backgroundColor: colors.surfaceSunken },
    hint: { ...typography.body, color: colors.ink2 },
  });
}
