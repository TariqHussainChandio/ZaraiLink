// List card for one consultation, with accept and decline buttons for the expert.
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Photo, StatusBadge } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import { useConsultationsText } from '../i18n/translations';
import type { ConsultationWithRelations } from '../../../expert';
import { formatAgo } from '../../../utils/dates';
import { PriorityBadge, priorityLabel } from './PriorityBadge';
import { isActiveStatus } from '../utils/requests';
import { cropLabel } from '../../constants/crops';

// The accept and decline actions shown on a new request.
interface ConsultationCardActions {
  onAccept: () => void;
  onDecline: () => void;
  /** Which button shows the spinner: the pressed one only (FA-11). Both are off while either runs. */
  pending?: 'accept' | 'decline' | null;
}

// Props for ConsultationCard.
export interface ConsultationCardProps {
  consultation: ConsultationWithRelations;
  counterpartyName: string;
  onPress: () => void;
  /** The expert's Accept and Decline, for a request still waiting for an answer. */
  actions?: ConsultationCardActions;
  /** The signed link of the first photo sent with the request (U7). */
  photoUrl?: string;
}

// Joins a count with the singular or plural word, e.g. "1 photo", "3 photos".

/** One consultation: what it is about, who with, how urgent, how long ago, and how many photos came with it. */
export function ConsultationCard({ consultation, counterpartyName, onPress, actions, photoUrl }: ConsultationCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  const photos = consultation.images.length;
  const active = isActiveStatus(consultation.status);
  // A request in the expert's queue is all "requested": the priority says more than the status, which they know.
  const showStatus = !actions;

  const details = [
    counterpartyName,
    consultation.crop ? cropLabel(consultation.crop.name) : null,
    formatAgo(consultation.created_at),
    photos > 0 ? t('shared.photos', { count: photos }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const spoken = [
    consultation.subject,
    t('card.from', { name: counterpartyName }),
    consultation.crop ? t('card.crop', { crop: cropLabel(consultation.crop.name) }) : null,
    active ? priorityLabel(t, consultation.priority) : null,
    formatAgo(consultation.created_at),
    photos > 0 ? t('shared.photos', { count: photos }) : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Card style={styles.card} pad="none">
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        android_ripple={{ color: theme.colors.ripple }}
        style={styles.body}
      >
        {/* Decorative: the spoken label says how many photos came with it. */}
        {photoUrl ? <Photo uri={photoUrl} style={styles.photo} accessible={false} importantForAccessibility="no" /> : null}
        <View style={styles.words}>
          <Text style={styles.subject}>{consultation.subject}</Text>
          <Text style={styles.meta}>{details}</Text>
          <View style={styles.badges}>
            {showStatus ? <StatusBadge kind="consultation" status={consultation.status} /> : null}
            {active ? <PriorityBadge priority={consultation.priority} /> : null}
          </View>
        </View>
      </Pressable>
      {actions ? (
        <View style={styles.actions}>
          <Button
            label={t('shared.decline')}
            variant="secondary"
            size="md"
            fullWidth={false}
            style={styles.action}
            loading={actions.pending === 'decline'}
            disabled={actions.pending === 'accept'}
            onPress={actions.onDecline}
          />
          <Button
            label={t('shared.accept')}
            size="md"
            fullWidth={false}
            style={styles.action}
            loading={actions.pending === 'accept'}
            disabled={actions.pending === 'decline'}
            onPress={actions.onAccept}
          />
        </View>
      ) : null}
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, typography }: Theme) {
  return StyleSheet.create({
    card: { overflow: 'hidden' },
    body: { flexDirection: 'row', padding: space[4], gap: space[3] },
    photo: { width: size.thumb, height: size.thumb, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
    words: { flex: 1, minWidth: 0, gap: space[1] },
    subject: { ...typography.bodyStrong, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink2 },
    badges: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space[2],
      marginTop: space[1],
    },
    actions: {
      flexDirection: 'row',
      gap: space[3],
      paddingHorizontal: space[4],
      paddingBottom: space[4],
    },
    action: { flex: 1 },
  });
}
