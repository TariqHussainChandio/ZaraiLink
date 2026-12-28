// Admin: one dealer or expert application with its documents, to approve or reject.
import React, { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Banner,
  Button,
  Card,
  ListGroup,
  ListRow,
  QueryState,
  ScreenScaffold,
  StatusBadge,
  StickyActionBar,
} from '../../common/components';
import { BUSINESS_TYPE_LABELS, SPECIALIZATION_LABELS } from '../../common/constants/labels';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import { placeLabel } from '../../common/constants/locations';
import type { ApplicationDecision } from '../../expert';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { ltrText } from '../../utils/bidi';
import { formatDay } from '../../utils/dates';
import { errorMessage } from '../../utils/errorMessage';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { DocumentViewer } from '../components/DocumentViewer';
import {
  useApplicationDocumentUrl,
  useDealerApplication,
  useDecideDealerApplication,
  useExpertApplication,
  useReviewVerification,
} from '../hooks/admin';
import { type AdminText, useAdminText } from '../i18n/translations';

// The applicant reads a rejection's reason in the app and in the email, so it must say something (A3a).
const MIN_REASON = 10;
// Keys under application.rejectionReasons; the chip puts the reason in the admin's language, as a typed one would be.
const REJECTION_REASONS = ['unclear', 'missing', 'mismatch'];
const DAY_MS = 24 * 60 * 60 * 1000;

interface Document {
  id: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
  required_document: { label: string } | null;
}

interface Section {
  title: string;
  /** Shown in the code face: an identifier, not a sentence. */
  rows: [label: string, value: string | null | undefined, code?: boolean][];
}

/** Whole days since an ISO time. */
function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS));
}

const isImage = (document: Document) => document.mime_type?.startsWith('image/') ?? false;

/** "Photo · 1.2 MB", "PDF · 340 KB": what the file is and how big, never its file name. */
function fileFacts(t: AdminText, document: Document): string {
  const kind = t(`application.fileKind.${isImage(document) ? 'photo' : document.mime_type === 'application/pdf' ? 'pdf' : 'file'}`);
  const size = document.size_bytes;
  if (size === null || size === undefined) return kind;
  const amount = size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
  return t('application.fileFacts', { kind, size: amount });
}

/**
 * One dealer or expert application, as SRDS §12 lists it (D4): who applied and where it stands, the documents named by
 * what they are (each opens in a zoomable viewer, or the phone's PDF viewer), the business or professional details, and the
 * decision in a bar at the bottom. Approving or rejecting writes the audit row with the decision (no second factor, D19);
 * the applicant is emailed after it (SRDS §9).
 */
export function ApplicationDetailScreen({ route }: AdminScreenProps<typeof ADMIN_HOME_ROUTES.ApplicationDetail>) {
  const { role, id } = route.params;
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const dealer = useDealerApplication(role === 'dealer' ? id : '');
  const expert = useExpertApplication(role === 'expert' ? id : '');
  const decideDealer = useDecideDealerApplication();
  const decideExpert = useReviewVerification();
  const documentUrl = useApplicationDocumentUrl();
  const [action, setAction] = useState<AdminAction | null>(null);
  const [outcome, setOutcome] = useState<{ verb: string; result: ApplicationDecision } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const query = role === 'dealer' ? dealer : expert;

  let name = '';
  let phone: string | null | undefined;
  let status: 'pending' | 'approved' | 'rejected' = 'pending';
  let statusReason: string | null | undefined;
  let submittedAt: string | null | undefined;
  let sections: Section[] = [];
  let documents: Document[] = [];
  let specializations: string[] = [];
  if (role === 'dealer' && dealer.data) {
    const d = dealer.data;
    const business = d.dealer_profile;
    name = d.full_name;
    phone = d.phone;
    status = d.account_status;
    statusReason = d.account_status_reason;
    submittedAt = d.application_submitted_at;
    documents = d.dealer_documents;
    sections = [
      {
        title: t('application.businessDetails'),
        rows: [
          [t('application.field.businessName'), business?.business_name],
          [t('application.field.businessType'), business ? BUSINESS_TYPE_LABELS[business.business_type] : null],
          [t('application.field.registrationNumber'), business?.registration_number, true],
          [t('application.field.address'), business?.business_address],
          [t('application.field.location'), business ? placeLabel(business) : null],
        ],
      },
    ];
  } else if (role === 'expert' && expert.data) {
    const e = expert.data;
    name = e.profile?.full_name ?? '';
    phone = e.profile?.phone;
    status = e.profile?.account_status ?? 'pending';
    statusReason = e.profile?.account_status_reason;
    submittedAt = e.profile?.application_submitted_at;
    documents = e.expert_documents ?? [];
    specializations = (e.expert_specializations ?? []).map(s => SPECIALIZATION_LABELS[s.specialization]);
    sections = [
      {
        title: t('application.professionalDetails'),
        rows: [
          [t('application.field.qualifications'), e.qualifications],
          [t('application.field.degree'), e.degree],
          [t('application.field.experience'), e.experience],
          [t('application.field.yearsExperience'), e.years_experience?.toString()],
          [t('application.field.institution'), e.institution_affiliation],
          [t('application.field.about'), e.professional_description],
        ],
      },
    ];
  }

  const decidable = status === 'pending' && !!submittedAt;
  const applicant = name || t('application.thisApplicant');
  const requirement = (document: Document) => document.required_document?.label ?? t('application.otherDocument');
  const imageDocuments = documents.filter(isImage).map(d => ({ id: d.id, label: requirement(d) }));
  const waitingDays = submittedAt ? daysSince(submittedAt) : 0;

  // Sends the approve or reject decision (with a reason) to the API.
  const decide = async (decision: 'approved' | 'rejected', reason?: string) => {
    const result =
      role === 'dealer'
        ? await decideDealer.mutateAsync({ id, status: decision, reason })
        : await decideExpert.mutateAsync({ expertId: id, decision, notes: reason ?? '' });
    setOutcome({ verb: decision === 'approved' ? t(`application.${role}.approved`) : t('application.rejected'), result });
    await query.refetch();
  };

  // Asks the admin to confirm approving the application.
  const askApprove = () => {
    setOutcome(null);
    setAction({
      title: t('application.approveTitle', { name: applicant }),
      // The approval reaches the app only on a fresh sign-in (A3a, `sign_in_again`), which the email tells them.
      message: t(`application.${role}.approveMessage`, { name: applicant }),
      confirmLabel: t(`application.${role}.approve`),
      run: () => decide('approved'),
      done: t('application.approvedDone', { name: applicant }),
    });
  };

  // Asks the admin for a reason before rejecting the application.
  const askReject = () => {
    setOutcome(null);
    setAction({
      title: t('application.rejectTitle', { name: applicant }),
      message: t('application.rejectMessage', { name: applicant }),
      confirmLabel: t('application.rejectConfirm'),
      destructive: true,
      reason: {
        label: t('application.reason'),
        chips: REJECTION_REASONS.map(key => t(`application.rejectionReasons.${key}`)),
        minLength: MIN_REASON,
        helper: t('application.reasonHelper', { count: MIN_REASON, name: applicant }),
      },
      run: reason => decide('rejected', reason),
      done: t('application.rejectedDone', { name: applicant }),
    });
  };

  // Opens a document: photos in the viewer, other files by their signed link.
  const open = async (document: Document) => {
    setFailure(null);
    if (isImage(document)) {
      setViewing(document.id);
      return;
    }
    // A PDF opens in the phone's own viewer, which reads PDFs better than an image view can.
    setOpeningId(document.id);
    try {
      const url = await documentUrl.mutateAsync({ role, applicantId: id, documentId: document.id });
      await Linking.openURL(url);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <>
      <ScreenScaffold
        onRefresh={() => query.refetch()}
        refreshing={query.isRefetching}
        footer={
          decidable ? (
            <StickyActionBar>
              <View style={styles.decision}>
                <View style={styles.decisionButton}>
                  <Button label={t('application.reject')} variant="secondary" size="lg" onPress={askReject} />
                </View>
                <View style={styles.decisionButton}>
                  <Button label={t(`application.${role}.approve`)} size="lg" onPress={askApprove} />
                </View>
              </View>
            </StickyActionBar>
          ) : undefined
        }
      >
        <QueryState query={query} failureTitle={t('application.failed')}>
          {query.data ? (
            <>
              <Card>
                <View style={styles.header}>
                  <Text style={styles.name} accessibilityRole="header">
                    {name || t('application.unnamed')}
                  </Text>
                  <StatusBadge kind="application" status={status} />
                </View>
                <Text style={styles.meta}>
                  {[
                    t(`application.${role}.word`),
                    submittedAt
                      ? status === 'pending'
                        ? waitingDays === 0
                          ? t('application.sentWaitingToday', { day: formatDay(submittedAt) })
                          : t('application.sentWaiting', { day: formatDay(submittedAt), count: waitingDays })
                        : t('application.sent', { day: formatDay(submittedAt) })
                      : t('application.notSent'),
                    phone ? ltrText(phone) : phone,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </Card>

              {statusReason && status !== 'approved' ? (
                <Banner tone="warning" title={status === 'rejected' ? t('application.notApproved') : t('application.notApprovedBefore')}>
                  {statusReason}
                </Banner>
              ) : null}

              {outcome ? (
                <Banner tone={outcome.result.email_delivered ? 'success' : 'warning'} title={outcome.verb}>
                  {outcome.result.email_delivered
                    ? t('application.emailed', { name: applicant })
                    : t('application.emailFailed', { name: applicant })}
                </Banner>
              ) : null}
              {failure ? <Banner tone="danger">{failure}</Banner> : null}

              <View>
                <Text style={styles.heading} accessibilityRole="header">
                  {t('application.documents')}
                </Text>
                {documents.length === 0 ? (
                  <Text style={styles.meta}>{t('application.noDocuments')}</Text>
                ) : (
                  <ListGroup>
                    {documents.map(document => (
                      <ListRow
                        key={document.id}
                        title={requirement(document)}
                        // The date tells a renewed document from the one it follows.
                        meta={openingId === document.id ? t('application.opening') : `${fileFacts(t, document)} · ${formatDay(document.created_at)}`}
                        onPress={() => open(document)}
                        accessibilityLabel={t(isImage(document) ? 'application.opensPhoto' : 'application.opensPdf', { name: requirement(document), facts: fileFacts(t, document) })}
                      />
                    ))}
                  </ListGroup>
                )}
              </View>

              {sections.map(section => (
                <Card key={section.title}>
                  <Text style={styles.heading} accessibilityRole="header">
                    {section.title}
                  </Text>
                  {section.rows.map(([label, value, code]) => (
                    <View key={label} style={styles.row}>
                      <Text style={styles.term}>{label}</Text>
                      <Text style={code ? styles.code : styles.value}>{value || '—'}</Text>
                    </View>
                  ))}
                </Card>
              ))}

              {specializations.length ? (
                <Card>
                  <Text style={styles.heading} accessibilityRole="header">
                    {t('application.specializations')}
                  </Text>
                  <View style={styles.badges}>
                    {specializations.map(label => (
                      <Badge key={label} label={label} tone="info" />
                    ))}
                  </View>
                </Card>
              ) : null}
            </>
          ) : null}
        </QueryState>
      </ScreenScaffold>

      <DocumentViewer
        visible={viewing !== null}
        onClose={() => setViewing(null)}
        role={role}
        applicantId={id}
        documents={imageDocuments}
        startId={viewing ?? undefined}
      />
      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
    name: { ...typography.title, color: colors.ink, flexShrink: 1 },
    meta: { ...typography.caption, color: colors.ink2, marginTop: space[1] },
    heading: { ...typography.bodyStrong, color: colors.ink, marginBottom: space[2] },
    row: { paddingVertical: space[1], gap: space[1] },
    term: { ...typography.caption, color: colors.ink3 },
    value: { ...typography.body, color: colors.ink },
    code: { ...typography.code, color: colors.ink },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
    // No flex here: the bar's wrapper is a column of automatic height, where flex: 1 collapses the row and the buttons
    // hang off the bottom of the screen.
    decision: { flexDirection: 'row', gap: space[3] },
    decisionButton: { flex: 1 },
  });
}
