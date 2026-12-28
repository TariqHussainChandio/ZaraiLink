// Consultation detail: case summary, AI report, assessments, chat thread and actions.
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { Check, ClipboardList, ShoppingBag } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import {
  Banner,
  Button,
  Card,
  ConfirmSheet,
  ListGroup,
  ListRow,
  PhotoViewer,
  QueryState,
  ScreenScaffold,
  Sheet,
  StickyActionBar,
  TextField,
  useSnackbar,
} from '../../components';
import { AddAssessmentSheet } from '../components/AddAssessmentSheet';
import { AiAssessmentCard } from '../components/AiAssessmentCard';
import { ConsultationMessageBubble } from '../components/ConsultationMessageBubble';
import { ExpertAssessmentPanel } from '../components/ExpertAssessmentPanel';
import { CaseSummaryCard } from '../components/CaseSummaryCard';
import type { AiSuggestion } from '../components/AiSuggestionBlock';
import { isClosedStatus } from '../utils/requests';
import { ChatInput, useAnnounceIncomingMessages } from '../../messaging';
import { RatingStars } from '../../reviews';
import { APP_TABS, MARKETPLACE_ROUTES } from '../../constants/routes';
import {
  useConsultation,
  useConsultationAssessments,
  useConsultationAttachmentUrls,
  useConsultationMessages,
  useConsultationReview,
  useCreateConsultationReview,
  useSendConsultationMessage,
  useUpdateConsultationStatus,
} from '../hooks/consultations';
import { useListingOptions } from '../../marketplace';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { useConsultationsText } from '../i18n/translations';
import type { ConsultationMessageWithListing, ConsultationStatus } from '../../../expert';
import { formatWhen } from '../../../utils/dates';
import { errorMessage } from '../../../utils/errorMessage';
import type { PickedPhoto } from '../../../utils/photoPicker';

// One row of the chat list: a day separator or a message.
type ThreadItem =
  { kind: 'day'; id: string; label: string } | { kind: 'message'; id: string; message: ConsultationMessageWithListing };

/** "Today", "Yesterday" or "8 Nov": the day part of the app's date format. */
const dayLabel = (iso: string) => formatWhen(iso).split(',', 1)[0] ?? '';

/** The thread with a separator wherever the day changes. */
function withDaySeparators(messages: ConsultationMessageWithListing[]): ThreadItem[] {
  const items: ThreadItem[] = [];
  let lastLabel = '';
  for (const message of messages) {
    const label = dayLabel(message.created_at);
    if (label !== lastLabel) {
      items.push({ kind: 'day', id: `day-${message.id}`, label });
      lastLabel = label;
    }
    items.push({ kind: 'message', id: message.id, message });
  }
  return items;
}

/** The statuses that say why nobody can write any more (`detail.closedReason.<status>`), told to the person looking. */
const CLOSED_REASON_STATUSES: readonly ConsultationStatus[] = ['closed', 'rejected', 'cancelled', 'expired'];

// Which photos the full-screen viewer shows, and which one is open.
interface ViewerState {
  photos: { uri: string; label: string }[];
  index: number;
}

/** A consultation: the case on top, the conversation under it, and what this person can do about it pinned at the
 * bottom for the case's status (D4), so a long thread never pushes "Mark resolved" off the screen (FA-17). */
export function ConsultationDetailScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  const snackbar = useSnackbar();
  const params = useRoute().params as {
    consultationId: string;
    aiSuggestion?: AiSuggestion;
  };
  const { consultationId } = params;
  // The scan's suggestion arrives with the request that came from a scan; absent for every other case.
  const aiSuggestion = params.aiSuggestion ?? null;
  const tabs = useAppTabNavigation();
  const userId = useAuthStore(state => state.user?.id);

  const consultationQuery = useConsultation(consultationId);
  const messagesQuery = useConsultationMessages(consultationId);
  const reviewQuery = useConsultationReview(consultationId);
  const assessmentsQuery = useConsultationAssessments(consultationId);
  const consultation = consultationQuery.data;
  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);
  const review = reviewQuery.data ?? null;
  const items = useMemo(() => withDaySeparators(messages), [messages]);
  // Every photo path in the case and its messages, to be signed for display.
  const attachmentPaths = useMemo(
    () => [...(consultation?.images ?? []), ...messages.flatMap(m => m.attachments)],
    [consultation, messages],
  );
  const { data: attachmentUrls = {} } = useConsultationAttachmentUrls(attachmentPaths);
  // The thread has no live region, so a message from the other person is announced as it arrives (A8, E4). Called
  // before the loading guards below, as a hook must be; the consultation may not have loaded yet.
  const otherPersonName =
    (consultation?.user_id === userId ? consultation?.expert?.full_name : consultation?.user?.full_name) ||
    t('detail.otherPerson');
  useAnnounceIncomingMessages(messagesQuery.data, userId, otherPersonName);

  const statusMutation = useUpdateConsultationStatus(consultationId);
  const send = useSendConsultationMessage(consultationId, userId);
  const reviewMutation = useCreateConsultationReview(consultationId);
  const sending = send.isPending;

  // Which status change is running, so only the button that was pressed shows the spinner (FA-11).
  const [pending, setPending] = useState<ConsultationStatus | null>(null);
  const [confirming, setConfirming] = useState<'decline' | 'cancel' | null>(null);
  const [recommendVisible, setRecommendVisible] = useState(false);
  const listingsQuery = useListingOptions(recommendVisible);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [reviewVisible, setReviewVisible] = useState(false);
  // Unrated until a star is chosen: a default of five would send praise nobody gave.
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFailure, setReviewFailure] = useState<string | null>(null);
  const [recommendFailure, setRecommendFailure] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [assessmentVisible, setAssessmentVisible] = useState(false);

  // Coming back to the consultation shows a status change or messages that arrived meanwhile.
  const { refetch: refetchConsultation } = consultationQuery;
  const { refetch: refetchMessages } = messagesQuery;
  const { refetch: refetchReview } = reviewQuery;
  const { refetch: refetchAssessments } = assessmentsQuery;
  useFocusEffect(
    useCallback(() => {
      refetchConsultation();
      refetchMessages();
      refetchReview();
      refetchAssessments();
    }, [refetchConsultation, refetchMessages, refetchReview, refetchAssessments]),
  );

  const isRequester = !!consultation && consultation.user_id === userId;
  const isExpert = !!consultation && consultation.expert_id === userId;
  const counterpartyName = (isRequester ? consultation?.expert?.full_name : consultation?.user?.full_name) || t('shared.unknown');

  // Moves the case to a new status and shows the result.
  const advance = async (to: ConsultationStatus) => {
    setPending(to);
    try {
      await statusMutation.mutateAsync(to);
    } catch (error) {
      snackbar.show(t('detail.updateFailed', { reason: errorMessage(error) }), undefined, 'error');
    } finally {
      setPending(null);
    }
  };

  // Sends a text message with optional photos.
  const onSend = async (body: string, images: PickedPhoto[]) => {
    if (!userId) return;
    try {
      await send.mutateAsync({ body, images });
    } catch (error) {
      snackbar.show(t('detail.messageFailed', { reason: errorMessage(error) }), undefined, 'error');
    }
  };

  // Sends the chosen listing as the expert's recommendation.
  const onSendRecommendation = async () => {
    const listing = listingsQuery.data?.find(l => l.id === selectedListingId);
    if (!userId || !listing) return;
    setRecommendFailure(null);
    try {
      await send.mutateAsync({
        body: `Recommended: ${listing.title}`,
        recommendedListingId: listing.id,
      });
      setRecommendVisible(false);
      setSelectedListingId(null);
      snackbar.show(t('detail.recommendationSent'));
    } catch (error) {
      setRecommendFailure(errorMessage(error));
    }
  };

  // Saves the requester's review of the expert.
  const onSubmitReview = async () => {
    if (!userId || !consultation?.expert_id || reviewRating === 0) return;
    setReviewFailure(null);
    try {
      await reviewMutation.mutateAsync({
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      });
      setReviewVisible(false);
      setReviewRating(0);
      setReviewComment('');
    } catch (error) {
      setReviewFailure(errorMessage(error));
    }
  };

  /** Opens `paths`' photos full screen on the tapped one, skipping any whose link has not arrived yet. */
  const openPhotos = (paths: string[], tapped: number, owner: string) => {
    const photos = paths
      .map((path, i) => ({
        i,
        uri: attachmentUrls[path],
        label: t('shared.photoOfFrom', { number: i + 1, count: paths.length, name: owner }),
      }))
      .filter((photo): photo is { i: number; uri: string; label: string } => !!photo.uri);
    const index = Math.max(
      0,
      photos.findIndex(photo => photo.i === tapped),
    );
    if (photos.length > 0)
      setViewer({
        photos: photos.map(({ uri, label }) => ({ uri, label })),
        index,
      });
  };

  const status = consultation?.status;
  const requesterName = consultation?.user?.full_name || t('shared.theRequester');
  const canReview = isRequester && status === 'resolved' && !review;
  const canRecommend = isExpert && (status === 'accepted' || status === 'in_progress');
  // The server allows only the assigned expert while the consultation is open (403 otherwise); this only hides the button.
  const canAssess = isExpert && (status === 'accepted' || status === 'in_progress');
  const expertName = consultation?.expert?.full_name || t('detail.theExpert');
  const assessments = assessmentsQuery.data ?? [];

  // The pinned actions, by who is looking and what the status allows. Only what this person can do now is shown.
  let actionBar: React.ReactNode = null;
  // While the chat is open the message box is the one bar at the bottom, and the actions sit above the thread; once it
  // is closed they take that place.
  const chatOpen = !!status && !isClosedStatus(status);
  if (consultation && status) {
    // Loading and disabled state for one status button.
    const busy = (to: ConsultationStatus) => ({
      loading: pending === to,
      disabled: pending !== null && pending !== to,
    });
    const recommend = canRecommend ? (
      <Button
        label={t('detail.recommend')}
        variant="secondary"
        size="lg"
        icon={ShoppingBag}
        fullWidth={false}
        style={styles.barButton}
        onPress={() => setRecommendVisible(true)}
      />
    ) : null;
    let primary: React.ReactNode = null;
    let secondary: React.ReactNode = recommend;
    if (isExpert && status === 'requested') {
      secondary = (
        <Button
          label={t('shared.decline')}
          variant="secondary"
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => setConfirming('decline')}
        />
      );
      primary = (
        <Button
          label={t('shared.accept')}
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => advance('accepted')}
          {...busy('accepted')}
        />
      );
    } else if (isExpert && status === 'accepted') {
      primary = (
        <Button
          label={t('detail.startWorking')}
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => advance('in_progress')}
          {...busy('in_progress')}
        />
      );
    } else if (isExpert && status === 'in_progress') {
      primary = (
        <Button
          label={t('detail.markResolved')}
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => advance('resolved')}
          {...busy('resolved')}
        />
      );
    } else if (isRequester && (status === 'requested' || status === 'accepted')) {
      primary = (
        <Button
          label={t('detail.cancelRequest')}
          variant="secondary"
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => setConfirming('cancel')}
        />
      );
    } else if (isRequester && status === 'resolved') {
      const close = (
        <Button
          label={t('detail.close')}
          variant={canReview ? 'secondary' : 'primary'}
          size="lg"
          fullWidth={false}
          style={styles.barButton}
          onPress={() => advance('closed')}
          {...busy('closed')}
        />
      );
      if (canReview) {
        secondary = close;
        primary = (
          <Button
            label={t('shared.writeReview')}
            size="lg"
            fullWidth={false}
            style={styles.barButton}
            onPress={() => setReviewVisible(true)}
          />
        );
      } else {
        primary = close;
      }
    }
    if (primary || secondary) {
      const row = (
        <View style={styles.barRow}>
          {secondary}
          {primary}
        </View>
      );
      actionBar = chatOpen ? <View style={styles.topActions}>{row}</View> : <StickyActionBar>{row}</StickyActionBar>;
    }
  }

  const composer =
    consultation && status && isClosedStatus(status) ? (
      <View style={styles.closed}>
        <Banner tone="info" title={t('detail.closedTitle')}>
          {CLOSED_REASON_STATUSES.includes(status) ? t(`detail.closedReason.${status}`) : t('detail.nothingMore')}
        </Banner>
      </View>
    ) : (
      <ChatInput onSend={onSend} sending={sending} />
    );

  const photoUrls = (consultation?.images ?? []).map(path => attachmentUrls[path]);

  const header = consultation ? (
    <View style={styles.header}>
      <CaseSummaryCard
        consultation={consultation}
        counterpartyName={counterpartyName}
        photoUrls={photoUrls}
        onOpenPhoto={index => openPhotos(consultation.images, index, requesterName)}
        ai={aiSuggestion}
      />
      {/* The AI report of the linked disease case, read through RLS (A6); advisory only (BR-13). */}
      {consultation.ai_report ? <AiAssessmentCard summary={consultation.ai_report} /> : null}
      {/* SRDS §35: the expert's answer is its own panel, never merged into the AI card above. */}
      <ExpertAssessmentPanel
        assessments={assessments}
        expertName={expertName}
        action={
          canAssess ? (
            <Button
              label={t('detail.addAssessment')}
              icon={ClipboardList}
              variant="secondary"
              onPress={() => setAssessmentVisible(true)}
            />
          ) : undefined
        }
      />
      {review ? (
        <Card>
          <Text style={styles.reviewTitle}>{isRequester ? t('detail.yourReview') : t('detail.reviewFrom', { name: requesterName })}</Text>
          <RatingStars value={review.rating} />
          {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
        </Card>
      ) : null}
      {messagesQuery.isError ? (
        <Banner
          tone="danger"
          title={t('detail.messagesFailed')}
          actionLabel={t('detail.tryAgain')}
          onAction={() => messagesQuery.refetch()}
        >
          {errorMessage(messagesQuery.error)}
        </Banner>
      ) : null}
    </View>
  ) : null;

  return (
    <ScreenScaffold
      scroll={false}
      footer={
        consultation ? (
          <View>
            {chatOpen ? null : actionBar}
            {composer}
          </View>
        ) : undefined
      }
    >
      <QueryState query={consultationQuery} failureTitle={t('detail.loadFailed')}>
        <View style={styles.flex}>
          {chatOpen ? actionBar : null}
          <FlashList
            data={items}
            // FlashList v2 has no `inverted`: the newest message is at the bottom and the list starts and follows there.
            maintainVisibleContentPosition={{
              startRenderingFromBottom: true,
              autoscrollToBottomThreshold: 0.2,
            }}
            keyExtractor={item => item.id}
            getItemType={item => item.kind}
            contentContainerStyle={styles.list}
            ListHeaderComponent={header}
            renderItem={({ item }) =>
              item.kind === 'day' ? (
                <Text style={styles.day} accessibilityRole="header">
                  {item.label}
                </Text>
              ) : (
                <ConsultationMessageBubble
                  message={item.message}
                  isOwn={item.message.sender_id === userId}
                  senderName={item.message.sender_id === userId ? t('detail.you') : counterpartyName}
                  attachmentUrls={attachmentUrls}
                  onPressPhoto={index =>
                    openPhotos(
                      item.message.attachments,
                      index,
                      item.message.sender_id === userId ? t('detail.youLower') : counterpartyName,
                    )
                  }
                  onPressRecommendation={listingId =>
                    navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.ListingDetail, { listingId })
                  }
                />
              )
            }
          />
        </View>
      </QueryState>

      <ConfirmSheet
        visible={confirming === 'decline'}
        onClose={() => setConfirming(null)}
        title={t('detail.declineTitle')}
        message={t('detail.declineMessage', { name: requesterName })}
        confirmLabel={t('detail.declineRequest')}
        keepLabel={t('detail.keepRequest')}
        destructive
        onConfirm={() => statusMutation.mutateAsync('rejected')}
      />
      <ConfirmSheet
        visible={confirming === 'cancel'}
        onClose={() => setConfirming(null)}
        title={t('detail.cancelTitle')}
        message={t('detail.cancelMessage', { name: counterpartyName })}
        confirmLabel={t('detail.cancelRequest')}
        keepLabel={t('detail.keepRequest')}
        destructive
        onConfirm={() => statusMutation.mutateAsync('cancelled')}
      />

      <Sheet
        visible={recommendVisible}
        onClose={() => setRecommendVisible(false)}
        title={t('detail.recommend')}
        footer={
          <Button
            label={t('detail.sendRecommendation')}
            loading={sending}
            disabled={!selectedListingId}
            onPress={onSendRecommendation}
          />
        }
      >
        <View style={styles.sheetBody}>
          {recommendFailure ? (
            <Banner tone="danger" title={t('detail.recommendFailed')}>
              {recommendFailure}
            </Banner>
          ) : null}
          <QueryState
            query={listingsQuery}
            isEmpty={(listingsQuery.data ?? []).length === 0}
            empty={{
              title: t('detail.noProducts'),
              description: t('detail.noProductsDescription'),
            }}
            failureTitle={t('detail.productsFailed')}
          >
            <ListGroup>
              {(listingsQuery.data ?? []).map(listing => (
                <ListRow
                  key={listing.id}
                  title={listing.title}
                  trailing={
                    selectedListingId === listing.id ? (
                      <Check color={theme.colors.ink} size={theme.size.iconMd} />
                    ) : undefined
                  }
                  accessibilityLabel={selectedListingId === listing.id ? t('detail.selected', { title: listing.title }) : listing.title}
                  onPress={() => setSelectedListingId(listing.id)}
                />
              ))}
            </ListGroup>
          </QueryState>
        </View>
      </Sheet>

      <Sheet
        visible={reviewVisible}
        onClose={() => setReviewVisible(false)}
        title={t('detail.rateTitle')}
        footer={
          <Button
            label={t('shared.submitReview')}
            loading={reviewMutation.isPending}
            disabled={reviewRating === 0}
            onPress={onSubmitReview}
          />
        }
      >
        <View style={styles.sheetBody}>
          {reviewFailure ? (
            <Banner tone="danger" title={t('shared.reviewFailed')}>
              {reviewFailure}
            </Banner>
          ) : null}
          <RatingStars value={reviewRating} size={theme.size.iconLg} onChange={setReviewRating} />
          <TextField
            label={t('shared.comment')}
            optional
            value={reviewComment}
            onChangeText={setReviewComment}
            multiline
            numberOfLines={3}
          />
        </View>
      </Sheet>

      <AddAssessmentSheet
        consultationId={consultationId}
        visible={assessmentVisible}
        onClose={() => setAssessmentVisible(false)}
      />

      <PhotoViewer
        visible={viewer !== null}
        onClose={() => setViewer(null)}
        photos={viewer?.photos ?? []}
        initialIndex={viewer?.index ?? 0}
      />
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    flex: { flex: 1 },
    list: { paddingTop: space[3], paddingBottom: space[3] },
    header: { gap: space[3], paddingBottom: space[3] },
    day: {
      ...typography.caption,
      color: colors.ink2,
      textAlign: 'center',
      paddingVertical: space[2],
    },
    reviewTitle: {
      ...typography.label,
      color: colors.ink,
      marginBottom: space[1],
    },
    reviewComment: {
      ...typography.body,
      color: colors.ink,
      marginTop: space[1],
    },
    barRow: { flexDirection: 'row', gap: space[3] },
    topActions: { paddingVertical: space[2] },
    barButton: { flex: 1 },
    closed: { padding: space[4], backgroundColor: colors.surface },
    sheetBody: { gap: space[4] },
  });
}
