// Scan Disease processing screen: uploads the photo, runs the model, then opens the result.
import { useNavigation, useRoute } from '@react-navigation/native';
import { Check, Circle } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Button, ListGroup, ListRow, ScreenScaffold, Spinner } from '../../common/components';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../state/authStore';
import { RoleScopeProvider, useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { ScanningPhoto } from '../components/ScanningPhoto';
import { failureCause, useRunDiseaseAnalysis } from '../hooks/disease';
import { navigateToConsultExpert } from './expertHandoff';
import { useAiText } from '../i18n/translations';

// What the upload screen passes in: the photo and the chosen crop.
interface RouteParams {
  imageUri: string;
  imageFileName: string | null;
  imageType: string | null;
  /** The shared crops table's row for the chosen crop, when it has one. */
  cropId: string | null;
  /** The chosen crop's key from GET /api/v1/disease/crops, sent to predict so the server can compare crops (D16). */
  cropKey: string | null;
  cropName: string | null;
}

// Only ever reached by Farmer — Disease Advisory is farmer-only (like Inventory is
// dealer-only), gated at the farmer home's "Is a crop sick?" card.
// Shows progress while the photo is checked, and clear options if it fails.
export function DiseaseProcessingScreen() {
  const t = useAiText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { imageUri, imageFileName, imageType, cropId, cropKey, cropName } = useRoute().params as RouteParams;
  const navigation = useNavigation<any>();
  const tabs = useAppTabNavigation();
  const userId = useAuthStore(state => state.user?.id);
  const analysis = useRunDiseaseAnalysis();
  const { mutate: analyze } = analysis;
  // Without a signed-in user the analysis can never start; show the failure state instead of a spinner that never ends.
  const signedOut = !userId;

  // Starts (or retries) the analysis and opens the result screen on success.
  const start = useCallback(() => {
    if (!userId) return;
    analyze(
      {
        userId,
        image: { uri: imageUri, fileName: imageFileName ?? undefined, mimeType: imageType ?? undefined },
        cropId,
        cropKey,
      },
      {
        onSuccess: ({ diseaseCaseId, prediction }) =>
          navigation.replace('DiseaseResult', { diseaseCaseId, cropMatches: prediction.crop_matches, chosenCropName: cropName }),
      },
    );
  }, [userId, imageUri, imageFileName, imageType, cropId, cropKey, cropName, navigation, analyze]);

  useEffect(() => {
    start();
    // Mount-only: the analysis starts once when the screen opens; a retry is the button below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = () => navigation.goBack();
  const takeAnother = () => navigation.goBack();
  // The photo goes along from the device, whatever happened to the upload; the case goes too when it was recorded
  // before the failure, so the consultation is still linked to it (A6).
  const askExpert = () =>
    navigateToConsultExpert(tabs, { cropId, cropName, imageUrl: imageUri, diseaseCaseId: analysis.createdCaseId });

  const failed = analysis.isError;
  const cause = failed ? failureCause(analysis.error) : null;
  const sending = analysis.stage === 'sending';

  return (
    <RoleScopeProvider scope="ai">
      <ScreenScaffold>
        {/* The banners are announced as they appear, so a TalkBack user hears why the check stopped. */}
        <View accessibilityLiveRegion="polite">
          {signedOut ? (
            <Banner tone="warning" title={t('processing.signInTitle')}>
              {t('processing.signInBody')}
            </Banner>
          ) : null}
          {failed && cause === 'photo' ? (
            <Banner tone="warning" title={t('processing.photoTitle')}>
              {t('processing.photoBody')}
            </Banner>
          ) : null}
          {failed && cause === 'offline' ? (
            <Banner tone="offline" title={t('processing.offlineTitle')}>
              {t('processing.offlineBody')}
            </Banner>
          ) : null}
          {failed && cause === 'unavailable' ? (
            <Banner tone="warning" title={t('processing.unavailableTitle')}>
              {t('processing.unavailableBody')}
            </Banner>
          ) : null}
          {failed && cause === 'other' ? (
            <Banner tone="danger" title={t('processing.otherTitle')}>
              {errorMessage(analysis.error)}
            </Banner>
          ) : null}
          {analysis.isPaused ? (
            <Banner tone="offline" title={t('processing.pausedTitle')}>
              {t('processing.pausedBody')}
            </Banner>
          ) : null}
        </View>

        {signedOut ? (
          <View style={styles.actions}>
            <Button label={t('processing.askExpert')} variant="secondary" onPress={askExpert} />
          </View>
        ) : failed ? (
          <View style={styles.actions}>
            {cause === 'photo' ? (
              <>
                <Button label={t('processing.takeAnother')} onPress={takeAnother} />
                <Button label={t('processing.askExpert')} variant="secondary" onPress={askExpert} />
              </>
            ) : (
              <>
                <Button label={t('processing.tryAgain')} onPress={start} />
                {cause === 'offline' ? null : <Button label={t('processing.askExpert')} variant="secondary" onPress={askExpert} />}
                <Button label={t('processing.cancel')} variant="quiet" onPress={cancel} />
              </>
            )}
          </View>
        ) : (
          <>
            <ScanningPhoto uri={imageUri} label={t('upload.photoLabel')} />
            {/* Announced, so a TalkBack user knows the app is working and has not frozen. */}
            <View accessibilityLiveRegion="polite">
              <ListGroup>
                <ListRow
                  leading={sending ? <Spinner /> : <Check color={theme.colors.status.success.mark} size={theme.size.iconMd} />}
                  title={t('processing.sending')}
                  meta={sending ? t('processing.working') : t('processing.done')}
                />
                <ListRow
                  leading={sending ? <Circle color={theme.colors.ink3} size={theme.size.iconMd} /> : <Spinner />}
                  title={t('processing.checking')}
                  meta={sending ? t('processing.next') : t('processing.working')}
                />
              </ListGroup>
            </View>
            <Button label={t('processing.cancel')} variant="quiet" onPress={cancel} />
          </>
        )}
      </ScreenScaffold>
    </RoleScopeProvider>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    actions: { gap: space[2] },
  });
}
