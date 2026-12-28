// Expert home (Requests tab): new consultation requests with Accept and Decline, plus figures.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Banner, ConfirmSheet, QueryState, ScreenScaffold, useSnackbar } from '../../common/components';
import { ConsultationCard, sortRequests, useConsultationAttachmentUrls, useConsultations, useDecideConsultation } from '../../common/consultations';
import type { ConsultationWithRelations } from '../types/expert';
import { QuickActions } from '../../common/components/dashboards/QuickActions';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { CONSULTATIONS_ROUTES, EXPERT_HOME_ROUTES, EXPERT_TABS } from '../../common/constants/routes';
import { useOwnExpertProfile } from '../hooks/experts';
import { navigateInTab } from '../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../state/authStore';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { useNameTitle } from '../../hooks/useNameTitle';
import { useExpertText } from '../i18n/translations';

/** The expert's Requests tab: only the requests nobody has answered yet, the most urgent and longest waiting first, each
 * with what an answer needs (who, which crop, how many photos) and Accept or Decline right on the card. Cases that are
 * already open live in the Cases tab. */
export function ExpertDashboardScreen() {
  // D20: the app bar names whose account this is.
  useNameTitle();
  const t = useExpertText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const snackbar = useSnackbar();
  const userId = useAuthStore(state => state.user?.id);
  const navigation = useNavigation<any>();
  const tabs = useAppTabNavigation();
  const profileQuery = useOwnExpertProfile(!!userId);
  const consultationsQuery = useConsultations(true, !!userId);
  const decide = useDecideConsultation();
  const profile = profileQuery.data;
  const [declining, setDeclining] = useState<ConsultationWithRelations | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);

  const { refetch: refetchProfile } = profileQuery;
  const { refetch: refetchConsultations, data: consultations } = consultationsQuery;
  // Reloads both the expert profile and the consultations.
  const load = useCallback(() => {
    refetchProfile();
    refetchConsultations();
  }, [refetchProfile, refetchConsultations]);

  useFocusEffect(
    useCallback(() => {
      if (userId) load();
    }, [userId, load]),
  );

  // A count is unknown ("—"), never zero, until the list has loaded.
  const known = consultations !== undefined;
  const requests = useMemo(
    () => sortRequests((consultations ?? []).filter(c => c.status === 'requested')),
    [consultations],
  );
  // The first photo of each request, signed so the queue shows the leaf (U7).
  const firstPhotos = useMemo(() => requests.flatMap(request => request.images.slice(0, 1)), [requests]);
  const { data: photoUrls = {} } = useConsultationAttachmentUrls(firstPhotos);
  const active = (consultations ?? []).filter(c => c.status === 'accepted' || c.status === 'in_progress').length;
  const resolved = (consultations ?? []).filter(c => c.status === 'resolved' || c.status === 'closed').length;

  // Opens one consultation in the Cases tab.
  const openCase = (consultationId: string) =>
    navigateInTab(tabs, EXPERT_TABS.Consultations, CONSULTATIONS_ROUTES.ConsultationDetail, { consultationId });
  // Each figure opens the Cases list on the half it counts (D20): new requests and active cases under Active, the
  // finished ones under Resolved.
  const openCases = (show: 'active' | 'resolved') =>
    navigateInTab(tabs, EXPERT_TABS.Consultations, CONSULTATIONS_ROUTES.ConsultationList, { show });

  // Accepts a request and offers to open it; shows the error on failure.
  const accept = async (request: ConsultationWithRelations) => {
    setAccepting(request.id);
    try {
      await decide.mutateAsync({ id: request.id, to: 'accepted' });
      snackbar.show(t('dashboard.accepted', { name: request.user?.full_name || t('dashboard.theRequester') }), {
        label: t('dashboard.open'),
        onPress: () => openCase(request.id),
      });
    } catch (error) {
      snackbar.show(t('dashboard.acceptFailed', { reason: errorMessage(error) }), undefined, 'error');
    } finally {
      setAccepting(null);
    }
  };

  return (
    <ScreenScaffold
      onRefresh={load}
      refreshing={consultationsQuery.isRefetching && !consultationsQuery.isPending}
      testID="expert-requests"
    >
      {/* A failed profile read is not "no profile": telling an approved expert to submit their qualifications again
          would be wrong, so the failure is shown with Retry instead (A8). */}
      {profile === undefined && profileQuery.isError ? (
        <Banner
          tone="danger"
          title={t('dashboard.profileFailedTitle')}
          actionLabel={profileQuery.isFetching ? undefined : t('dashboard.retry')}
          onAction={load}
        >
          {errorMessage(profileQuery.error)}
        </Banner>
      ) : profileQuery.isSuccess && !profile ? (
        <Banner
          tone="info"
          title={t('dashboard.completeTitle')}
          actionLabel={t('dashboard.completeAction')}
          onAction={() => navigation.navigate(EXPERT_HOME_ROUTES.ExpertApplication)}
        >
          {t('dashboard.completeBody')}
        </Banner>
      ) : profile?.verification_status === 'pending' ? (
        <Banner tone="warning" title={t('dashboard.pendingTitle')}>
          {t('dashboard.pendingBody')}
        </Banner>
      ) : profile?.verification_status === 'rejected' ? (
        <Banner
          tone="danger"
          title={t('dashboard.rejectedTitle')}
          actionLabel={t('dashboard.rejectedAction')}
          onAction={() => navigation.navigate(EXPERT_HOME_ROUTES.ExpertApplication)}
        >
          {t('dashboard.rejectedBody')}
        </Banner>
      ) : null}

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <StatTile label={t('dashboard.newRequests')} value={known ? requests.length : null} onPress={() => openCases('active')} />
        </View>
        <View style={styles.stat}>
          <StatTile label={t('dashboard.activeCases')} value={known ? active : null} onPress={() => openCases('active')} />
        </View>
        <View style={styles.stat}>
          <StatTile label={t('dashboard.resolved')} value={known ? resolved : null} onPress={() => openCases('resolved')} />
        </View>
      </View>

      <QuickActions
        actions={[{ label: t('dashboard.analytics'), onPress: () => navigation.navigate(EXPERT_HOME_ROUTES.Analytics) }]}
      />

      <Text style={styles.sectionTitle} accessibilityRole="header">
        {t('dashboard.newRequests')}
      </Text>
      <QueryState
        query={consultationsQuery}
        isEmpty={requests.length === 0}
        empty={{
          title: t('dashboard.emptyTitle'),
          description: t('dashboard.emptyBody'),
        }}
        failureTitle={t('dashboard.failureTitle')}
      >
        <View style={styles.requests}>
          {requests.map(request => (
            <ConsultationCard
              key={request.id}
              consultation={request}
              photoUrl={photoUrls[request.images[0] ?? '']}
              counterpartyName={request.user?.full_name || t('dashboard.unknown')}
              onPress={() => openCase(request.id)}
              actions={{
                onAccept: () => accept(request),
                onDecline: () => setDeclining(request),
                pending: accepting === request.id ? 'accept' : null,
              }}
            />
          ))}
        </View>
      </QueryState>

      <ConfirmSheet
        visible={declining !== null}
        onClose={() => setDeclining(null)}
        title={t('dashboard.declineTitle')}
        message={t('dashboard.declineMessage', { name: declining?.user?.full_name || t('dashboard.theRequesterStart') })}
        confirmLabel={t('dashboard.declineConfirm')}
        keepLabel={t('dashboard.declineKeep')}
        destructive
        onConfirm={() => (declining ? decide.mutateAsync({ id: declining.id, to: 'rejected' }) : undefined)}
      />
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
    stat: { flexGrow: 1, flexBasis: '45%' },
    sectionTitle: { ...typography.title, color: colors.ink },
    requests: { gap: space[3] },
  });
}
