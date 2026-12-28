// Panel listing the expert's assessments of a case, newest first.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, StatusBadge } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import { formatDay } from '../../../utils/dates';
import { useConsultationsText } from '../i18n/translations';
import type { ConsultationAssessment } from '../types/consultations';

// Props for ExpertAssessmentPanel.
interface ExpertAssessmentPanelProps {
  assessments: ConsultationAssessment[];
  expertName: string;
  /** The assigned expert's way in to add one; absent for everyone else. */
  action?: React.ReactNode;
}

/** The Expert Assessments, newest first, always labelled as the expert's and kept apart from the AI assessment (SRDS §35).
 * They are append-only: a later one supersedes an earlier one, so the history stays visible. */
export function ExpertAssessmentPanel({ assessments, expertName, action }: ExpertAssessmentPanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  // Sorts the assessments so the newest comes first.
  const newestFirst = useMemo(
    () => [...assessments].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [assessments],
  );

  return (
    <Card style={styles.card}>
      <Text style={styles.overline} accessibilityRole="header">
        {t('assessmentPanel.title')}
      </Text>
      <Text style={styles.byline}>{t('assessmentPanel.by', { name: expertName })}</Text>
      {newestFirst.length === 0 ? (
        <Text style={styles.empty}>{t('assessmentPanel.none')}</Text>
      ) : (
        newestFirst.map((assessment, index) => (
          <View key={assessment.id} style={[styles.entry, index > 0 && styles.divided]}>
            <View style={styles.entryHeader}>
              <StatusBadge kind="assessment" status={assessment.verdict} size="sm" />
              <Text style={styles.date}>{formatDay(assessment.created_at)}</Text>
            </View>
            {assessment.diagnosis ? (
              <>
                <Text style={styles.label}>{t('shared.diagnosis')}</Text>
                <Text style={styles.text}>{assessment.diagnosis}</Text>
              </>
            ) : null}
            {assessment.recommendations ? (
              <>
                <Text style={styles.label}>{t('shared.recommendations')}</Text>
                <Text style={styles.text}>{assessment.recommendations}</Text>
              </>
            ) : null}
          </View>
        ))
      )}
      {action ? <View style={styles.action}>{action}</View> : null}
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, fontWeight, borders }: Theme) {
  return StyleSheet.create({
    card: {
      marginTop: space[3],
    },
    // A kicker in sentence case (D15): the retired uppercase `overline` style is gone from the theme.
    overline: {
      ...typography.caption,
      fontWeight: fontWeight.bold,
      color: colors.ink2,
    },
    byline: {
      ...typography.caption,
      color: colors.ink2,
      marginBottom: space[2],
    },
    empty: {
      ...typography.body,
      color: colors.ink2,
    },
    entry: {
      paddingVertical: space[2],
    },
    divided: {
      borderTopWidth: borders.hairline,
      borderTopColor: colors.line,
    },
    entryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: space[2],
      marginBottom: space[1],
    },
    date: {
      ...typography.caption,
      color: colors.ink2,
    },
    label: {
      ...typography.label,
      color: colors.ink,
      marginTop: space[2],
    },
    text: {
      ...typography.body,
      color: colors.ink,
    },
    action: {
      marginTop: space[3],
    },
  });
}
