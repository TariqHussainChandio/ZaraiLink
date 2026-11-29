// Admin: one consultation, with actions to close or cancel it with a reason.
import { Ban, CircleCheck } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  ScreenState,
  Sheet,
  StatusBadge,
  TextField,
  useToast,
} from '../../common/components';
import type { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { useAdminConsultation, useModerateConsultation } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';
import { cropLabel } from '../../common/constants/crops';

type Action = 'close' | 'cancel';

// The database lets an admin close or cancel only a consultation still open (guard_consultations_update; SRDS §14).
const MODERATABLE = ['requested', 'accepted', 'in_progress', 'resolved'];

// Each action's sheet title, button and done message are keys under consultationDetail.<action>.

const WHEN = new Intl.DateTimeFormat('en-PK', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/**
 * One consultation as the admin moderates it (SRDS §14): who asked whom about what, the AI report it started from (if
 * any, advisory only: BR-13), and Close or Cancel with a reason the farmer and the expert read. Moderation is audited by
 * the API as "Consultation Moderated" (BR-15, SRDS §51).
 */
export function ConsultationModerationDetailScreen({
  route,
}: AdminScreenProps<typeof ADMIN_HOME_ROUTES.ConsultationModerationDetail>) {
  const { consultationId } = route.params;
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const query = useAdminConsultation(consultationId);
  const moderate = useModerateConsultation();
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const toast = useToast();

  if (!query.data) {
    return (
      <ScreenState
        query={query}
        errorTitle={t('consultationDetail.failed')}
        empty={{
          title: t('consultationDetail.notFound'),
          description: t('consultationDetail.notFoundHint'),
        }}
      />
    );
  }

  const consultation = query.data;
  const report = consultation.ai_report?.report;
  const canModerate = MODERATABLE.includes(consultation.status);

  // Opens the reason sheet for closing or cancelling.
  const open = (next: Action) => {
    setReason('');
    setReasonError(undefined);
    setAction(next);
  };

  // Checks the reason and sends the close or cancel action to the API.
  const confirm = async () => {
    if (!action) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError(t('consultationDetail.reasonRequired'));
      return;
    }
    const chosen = action;
    setAction(null);
    setFailure(null);
    try {
      await moderate.mutateAsync({
        id: consultationId,
        action: chosen,
        reason: trimmed,
      });
      toast.success(t(`consultationDetail.${chosen}.done`));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {consultation.subject}
          </Text>
          <StatusBadge kind="consultation" status={consultation.status} />
        </View>
        <Text
          style={styles.meta}
        >{t('consultationDetail.farmer', { name: consultation.user?.full_name || t('consultationDetail.unknown') })}</Text>
        <Text
          style={styles.meta}
        >{t('consultationDetail.expert', { name: consultation.expert?.full_name || t('consultationDetail.notAssigned') })}</Text>
        {consultation.crop ? (
          <Text style={styles.meta}>{t('consultationDetail.crop', { name: cropLabel(consultation.crop.name) })}</Text>
        ) : null}
        <Text
          style={styles.meta}
        >{t('consultationDetail.opened', { when: WHEN.format(new Date(consultation.created_at)) })}</Text>
        <Text
          style={styles.meta}
        >{t('consultationDetail.lastChange', { when: WHEN.format(new Date(consultation.updated_at)) })}</Text>
      </Card>

      {consultation.moderation_reason ? (
        <Banner tone="warning" title={t('consultationDetail.adminReason')}>
          {consultation.moderation_reason}
        </Banner>
      ) : null}
      {failure ? <Banner tone="danger">{failure}</Banner> : null}

      {consultation.problem_description ? (
        <Card>
          <Text style={styles.heading}>{t('consultationDetail.problem')}</Text>
          <Text style={styles.body}>{consultation.problem_description}</Text>
        </Card>
      ) : null}

      {report ? (
        <Card>
          <Text style={styles.heading}>{t('consultationDetail.aiReport')}</Text>
          <Text style={styles.body}>
            {report.is_healthy
              ? t('consultationDetail.healthy', { crop: report.crop })
              : t('consultationDetail.disease', { crop: report.crop, disease: report.disease })}
          </Text>
          <Text style={styles.meta}>
            {report.confidence_band === 'confident'
              ? t('consultationDetail.confident')
              : t('consultationDetail.lowConfidence')}
          </Text>
          <Text style={styles.meta}>{report.disclaimer}</Text>
        </Card>
      ) : null}

      {canModerate ? (
        <View style={styles.actions}>
          <Button
            label={t('consultationDetail.closeButton')}
            icon={CircleCheck}
            variant="secondary"
            disabled={moderate.isPending}
            onPress={() => open('close')}
          />
          <Button
            label={t('consultationDetail.cancelButton')}
            icon={Ban}
            variant="danger"
            loading={moderate.isPending}
            onPress={() => open('cancel')}
          />
        </View>
      ) : null}

      <Sheet
        visible={action !== null}
        onClose={() => setAction(null)}
        title={action ? t(`consultationDetail.${action}.title`) : undefined}
      >
        <View style={styles.sheet}>
          <TextField
            label={t('consultationDetail.reason')}
            helper={t('consultationDetail.reasonHelper')}
            value={reason}
            onChangeText={text => {
              setReason(text);
              setReasonError(undefined);
            }}
            error={reasonError}
            multiline
          />
          {action ? (
            <Button
              label={t(`consultationDetail.${action}.button`)}
              icon={action === 'cancel' ? Ban : CircleCheck}
              variant={action === 'cancel' ? 'danger' : 'primary'}
              onPress={confirm}
            />
          ) : null}
        </View>
      </Sheet>
    </ScrollView>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.ground },
    content: { padding: space[4], gap: space[3] },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space[2],
      marginBottom: space[2],
    },
    title: { ...typography.title, flex: 1, color: colors.ink },
    heading: {
      ...typography.bodyStrong,
      color: colors.ink,
      marginBottom: space[1],
    },
    body: { ...typography.body, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink2, marginTop: space[1] },
    actions: { gap: space[2] },
    sheet: { gap: space[3] },
  });
}
