// Scan Disease result screen: the advisory AI report with an "Ask an expert" button (BR-13).
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { CircleAlert, ImageOff } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Banner,
  Button,
  ScreenScaffold,
  ScreenState,
  Skeleton,
  StatusBadge,
  StickyActionBar,
} from '../../common/components';
import { HOME_ROUTES } from '../../common/constants/routes';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { RoleScopeProvider, useTheme, type Theme } from '../../theme';
import { useDiseaseCase } from '../hooks/disease';
import { confidenceLevel, type ConfidenceLevel, type DiseaseCaseWithPrediction } from '../types/disease';
import { navigateToConsultExpert } from './expertHandoff';
import { cropLabel } from '../../common/constants/crops';
import { useAiText } from '../i18n/translations';

// What the processing screen passes in: the case id and whether the crop matched.
interface RouteParams {
  diseaseCaseId: string;
  /** From the predict answer: false when the model read the photo as another crop than the chosen one (D16). */
  cropMatches?: boolean | null;
  chosenCropName?: string | null;
}

// Confidence in words first, the number second: a percentage alone means little in the field, and it is never a
// success-green badge beside a disease (FA-06). Text keys in the "ai" namespace, read at render time.
const CONFIDENCE_WORDS: Record<ConfidenceLevel, { badge: string; sentence: string }> = {
  high: { badge: 'confidence.highBadge', sentence: 'confidence.highSentence' },
  medium: { badge: 'confidence.mediumBadge', sentence: 'confidence.mediumSentence' },
  low: { badge: 'confidence.lowBadge', sentence: 'confidence.lowSentence' },
};

// The style sheet type, passed down to the child components.
type Styles = ReturnType<typeof makeStyles>;

// Only ever reached by Farmer — Disease Advisory is farmer-only (like Inventory is
// dealer-only), gated at the farmer home's "Is a crop sick?" card, so the expert action and the
// marketplace tap-through can assume a farmer's nav tree.
// Loads the case and shows the result, a loading skeleton, or an error.
export function DiseaseResultScreen() {
  const t = useAiText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { diseaseCaseId, cropMatches, chosenCropName } = useRoute().params as RouteParams;
  const diseaseCaseQuery = useDiseaseCase(diseaseCaseId);
  const { refetch } = diseaseCaseQuery;

  // The photo link is signed for ten minutes only (access is re-checked through RLS on every fetch), so the case is
  // fetched again whenever the screen regains focus: a farmer coming back to it gets a fresh link, never a dead one.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  return (
    <RoleScopeProvider scope="ai">
      <ScreenState
        query={diseaseCaseQuery}
        errorTitle={t('result.loadFailed')}
        // A case is one record, never a list: only a missing record counts as empty.
        isEmpty={() => false}
        empty={{
          title: t('result.loadFailed'),
          description: t('result.loadFailedBody'),
          actionLabel: t('result.tryAgain'),
          onAction: () => {
            diseaseCaseQuery.refetch();
          },
        }}
        skeleton={<ResultSkeleton styles={styles} />}
      >
        {diseaseCase => (
          <ResultContent
            diseaseCase={diseaseCase}
            mismatch={cropMatches === false}
            chosenCropName={chosenCropName ?? null}
            styles={styles}
          />
        )}
      </ScreenState>
    </RoleScopeProvider>
  );
}

/** The loading shape of the result: the photo, the disease name and a few report lines. */
function ResultSkeleton({ styles }: { styles: Styles }) {
  const t = useAiText();
  return (
    <View style={styles.skeleton} accessible accessibilityLabel={t('result.loading')}>
      <Skeleton style={styles.photo} />
      <Skeleton style={styles.skeletonTitle} />
      <Skeleton style={styles.skeletonLine} />
      <Skeleton style={styles.skeletonLine} />
      <Skeleton style={styles.skeletonLineShort} />
    </View>
  );
}

// The result body: disclaimer, photo, disease name, confidence and the report lists.
function ResultContent({
  diseaseCase,
  mismatch,
  chosenCropName,
  styles,
}: {
  diseaseCase: DiseaseCaseWithPrediction;
  mismatch: boolean;
  chosenCropName: string | null;
  styles: Styles;
}) {
  const t = useAiText();
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const tabs = useAppTabNavigation();
  const report = diseaseCase.report ?? null;
  // Null when the photo is no longer in storage: the result still shows, with a placeholder for the picture.
  const imageUrl = diseaseCase.image_signed_url ?? null;
  const level = report ? confidenceLevel(report) : 'low';
  // The backend decides the band (threshold 0.60) so the app and the expert's view never disagree on it.
  const isLow = level === 'low';
  const percent = Math.round((report?.confidence_score ?? 0) * 100);

  // BR-13: every result routes to an expert, so the action is always on screen, whatever the result says.
  const askExpert = () =>
    navigateToConsultExpert(tabs, {
      cropId: diseaseCase.crop_id,
      // The server keeps the crop's English name; the hand-off subject is written in the language shown (D21).
      cropName: diseaseCase.crop ? cropLabel(diseaseCase.crop.name) : chosenCropName,
      imageUrl,
      predictedDisease: mismatch ? undefined : report?.predicted_disease,
      diseaseCaseId: diseaseCase.id,
    });

  const footer = (
    <StickyActionBar>
      <Button label={t('result.askExpert')} size="lg" onPress={askExpert} />
    </StickyActionBar>
  );

  return (
    <ScreenScaffold footer={footer}>
      {mismatch ? (
        <Banner
          tone="advisory"
          title={
            chosenCropName
              ? t('result.mismatchTitleCrop', { crop: chosenCropName.toLowerCase() })
              : t('result.mismatchTitle')
          }
        >
          {t('result.mismatchBody')}
        </Banner>
      ) : report ? (
        // BR-13: every result carries the advisory disclaimer, worded by the knowledge base, never by the app.
        <Banner tone="advisory" title={t('result.suggestionTitle')}>
          {report.disclaimer}
        </Banner>
      ) : null}

      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          style={styles.photo}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('result.photoLabel')}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.photo, styles.photoMissing]} accessible accessibilityLabel={t('result.photoMissing')}>
          <ImageOff size={theme.size.iconMd} color={theme.colors.ink2} />
          <Text style={styles.meta}>{t('result.photoMissing')}</Text>
        </View>
      )}

      {report && !mismatch ? (
        <>
          <View style={styles.stack}>
            <Text style={styles.name} accessibilityRole="header">
              {report.is_healthy ? t('result.healthyLeaf') : report.disease}
            </Text>
            <Text style={styles.meta}>{report.crop}</Text>
            {/* Read as words first: "Not sure" means more to a listener than a bare percentage. */}
            <View
              style={styles.inline}
              accessible
              accessibilityLabel={t('result.confidenceSpoken', { badge: t(CONFIDENCE_WORDS[level].badge), percent })}
            >
              <Badge label={t(CONFIDENCE_WORDS[level].badge)} tone={isLow ? 'warning' : 'info'} icon={CircleAlert} />
              <Text style={styles.meta}>{t('result.confidenceLine', { sentence: t(CONFIDENCE_WORDS[level].sentence), percent })}</Text>
            </View>
            <View
              style={styles.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={t('result.percentSpoken', { percent })}
              accessibilityValue={{ min: 0, max: 100, now: percent }}
            >
              <View style={[styles.fill, { width: `${percent}%` }]} />
            </View>
          </View>

          {report.review_status === 'pending_review' ? (
            <View style={styles.inline}>
              <StatusBadge kind="knowledge" status={report.review_status} size="sm" />
              {/* The badge already says "Pending agronomist review"; the line beside it says what that means for the
                  farmer, so the status is not read twice (A8). */}
              <Text style={styles.meta}>{t('result.draftAdvice')}</Text>
            </View>
          ) : null}

          {isLow ? (
            <Banner tone="warning" title={t('result.lowTitle')}>
              {t('result.lowBody')}
            </Banner>
          ) : null}

          {report.is_healthy ? (
            <>
              {/* BR-13: a healthy class is still the AI's estimate from one photo, never an all-clear; the expert
                  action stays visible for it too. */}
              <Banner tone="info" title={t('result.healthyTitle')}>
                {t('result.healthyBody')}
              </Banner>
              <ReportList title={t('result.preventiveCare')} items={report.precautions} styles={styles} />
            </>
          ) : (
            <>
              <ReportList title={t('result.symptoms')} items={report.symptoms} styles={styles} />
              <ReportList title={t('result.treatment')} items={report.treatment} styles={styles} />
              <ReportList title={t('result.precautions')} items={report.precautions} styles={styles} />
            </>
          )}

          {report.advisory ? (
            <View style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                {t('result.advisory')}
              </Text>
              <Text style={styles.body}>{report.advisory}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {!report && !mismatch ? (
        <Text style={styles.body}>
          {diseaseCase.status === 'failed'
            ? t('result.failed')
            : t('result.noPrediction')}
        </Text>
      ) : null}

      <Button label={t('result.scanAnother')} variant="quiet" onPress={() => navigation.navigate(HOME_ROUTES.DiseaseAdvisory)} />
    </ScreenScaffold>
  );
}

/** One titled list of the report; an empty list is left out rather than shown as a bare heading. */
function ReportList({ title, items = [], styles }: { title: string; items?: string[]; styles: Styles }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {items.map((item, index) => (
        <Text key={index} style={styles.body}>
          {`•  ${item}`}
        </Text>
      ))}
    </View>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, radius, typography, size }: Theme) {
  return StyleSheet.create({
    skeleton: { flex: 1, backgroundColor: colors.surface, padding: space[4], gap: space[2] },
    photo: { width: '100%', height: size.photoHero, borderRadius: radius.md, backgroundColor: colors.surfaceSunken },
    photoMissing: { alignItems: 'center', justifyContent: 'center', gap: space[2] },
    skeletonTitle: { width: '60%', height: typography.title.fontSize },
    skeletonLine: { width: '100%', height: typography.caption.fontSize },
    skeletonLineShort: { width: '40%', height: typography.caption.fontSize },
    stack: { gap: space[2] },
    name: { ...typography.titleLg, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink2 },
    inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2] },
    track: { height: space[2], borderRadius: radius.pill, backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.accent.ai.mark },
    section: { gap: space[2] },
    heading: { ...typography.title, color: colors.ink },
    body: { ...typography.bodyLg, color: colors.ink },
  });
}
