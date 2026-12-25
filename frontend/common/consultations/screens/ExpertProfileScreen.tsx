// Expert profile: details, reviews and a button to request a consultation.
import { MessageSquarePlus, UserX } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar, Button, QueryState, ScreenScaffold } from '../../components';
import { RatingSummary, ReviewCard } from '../../reviews';
import { CONSULTATIONS_ROUTES } from '../../constants/routes';
import { useExpertProfile } from '../../../expert';
import { useTheme, type Theme } from '../../../theme';
import { useConsultationsText } from '../i18n/translations';
import type { ConsultationsScreenProps } from '../../../navigation/stacks/ConsultationsNavigator';
import { SPECIALIZATION_LABELS } from '../../constants/labels';

// Shows one expert's profile and lets the user ask them for help.
export function ExpertProfileScreen({ route, navigation }: ConsultationsScreenProps<'ExpertProfile'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  const { expertId, prefill } = route.params;
  const query = useExpertProfile(expertId);
  const { data } = query;
  const expert = data?.expert;
  const reviews = data?.reviews ?? [];

  const specializations = expert?.expert_specializations.map(s => SPECIALIZATION_LABELS[s.specialization]) ?? [];

  return (
    <ScreenScaffold>
      <QueryState
        query={query}
        failureTitle={t('profile.loadFailed')}
        isEmpty={!!data && !data.expert}
        empty={{ title: t('profile.notFound'), description: t('profile.notFoundDescription'), icon: UserX }}
      >
        {expert ? (
          <>
            <View style={styles.header}>
              <Avatar name={expert.profile?.full_name} uri={expert.profile?.avatar_url} size={theme.size.avatarLg} />
              <Text style={styles.name} accessibilityRole="header">
                {expert.profile?.full_name || t('shared.expert')}
              </Text>
              {expert.degree ? <Text style={styles.degree}>{expert.degree}</Text> : null}
              <RatingSummary reviews={reviews} />
            </View>

            {specializations.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  {t('profile.specializations')}
                </Text>
                <Text style={styles.sectionText}>{specializations.join(', ')}</Text>
              </View>
            ) : null}

            {expert.qualifications ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  {t('profile.qualifications')}
                </Text>
                <Text style={styles.sectionText}>{expert.qualifications}</Text>
              </View>
            ) : null}

            {expert.experience ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  {t('profile.experience')}
                </Text>
                <Text style={styles.sectionText}>{expert.experience}</Text>
              </View>
            ) : null}

            {expert.professional_description ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  {t('profile.about')}
                </Text>
                <Text style={styles.sectionText}>{expert.professional_description}</Text>
              </View>
            ) : null}

            {/* No direct "Message" here: a farmer talks to an expert inside a consultation (SRDS §30, A5). */}
            <Button
              label={t('profile.ask')}
              icon={MessageSquarePlus}
              onPress={() =>
                navigation.navigate(CONSULTATIONS_ROUTES.RequestConsultation, {
                  expertId,
                  prefill,
                })
              }
              style={styles.action}
            />

            {reviews.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  {t('shared.reviews')}
                </Text>
                {reviews.map(review => (
                  <ReviewCard key={review.id} review={review} />
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, fontWeight }: Theme) {
  return StyleSheet.create({
    header: {
      alignItems: 'center',
      marginBottom: space[4],
    },
    name: {
      marginTop: space[2],
      ...typography.titleLg,
      color: colors.ink,
    },
    degree: {
      marginTop: space[1] / 2,
      ...typography.caption,
      color: colors.ink2,
    },
    section: {
      marginBottom: space[4],
    },
    sectionTitle: {
      ...typography.caption,
      fontWeight: fontWeight.semibold,
      color: colors.ink2,
      marginBottom: space[1],
    },
    sectionText: {
      ...typography.body,
      color: colors.ink,
    },
    action: {
      marginBottom: space[3],
    },
  });
}
