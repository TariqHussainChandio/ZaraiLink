// Admin: API calls for the admin screens (all routes need the admin role).
import { apiFetch, apiFetchPage, type Page } from '../../services/api/client';
import type { ListingWithRelations } from '../../common/marketplace';
import type { Profile } from '../../common/types/profile';
import type { Role } from '../../common/constants/roles';
import type { ReportStatus, ReportWithReporter } from '../types/reports';
import type { OrderWithItems } from '../../common/orders';
import { fetchPaymentByOrderId } from '../../common/payments';
import type { ApplicationDocument, BusinessType } from '../../common/auth';
import type { AdminCategory, CategoryInput, CategoryUpdateInput } from '../types/categories';
import type { AdminRequiredDocument, RequiredDocumentInput, RequiredDocumentUpdate } from '../types/requiredDocuments';
import type { ApplicationDecision } from '../../expert';
import type { AdminQueues, OrderWithItems as AdminOrder } from '../../services/api/generated/types.gen';
import type { AiActivity, DiseaseKnowledgeEntry, DiseaseKnowledgeUpdate } from '../types/ai';
import type { AuditEventNameEntry, AuditLogEntryWithActor } from '../types/audit';
import type {
  ConsultationDetail,
  ConsultationStatus,
  ConsultationWithRelations,
  ModerateConsultationRequest,
} from '../types/consultations';
import type { DisputeOutcome, OrderStatusHistoryEntry } from '../types/orders';
import type { Review, ReviewWithBuyer } from '../types/reviews';

export interface PlatformStats {
  totalUsers: number;
  usersByRole: Record<string, number>;
  totalListings: number;
  totalOrders: number;
}

interface ApiPlatformStats {
  total_users: number;
  users_by_role: Record<string, number>;
  total_listings: number;
  total_orders: number;
}

// Reads the platform totals and maps them to the app's shape.
export async function fetchPlatformStats(): Promise<PlatformStats> {
  const data = await apiFetch<ApiPlatformStats>('/api/v1/admin/stats');
  return {
    totalUsers: data.total_users,
    usersByRole: data.users_by_role,
    totalListings: data.total_listings,
    totalOrders: data.total_orders,
  };
}

/** How many rows one request asks for; the API's own ceiling is 100. Every list pages past it with "Load more". */
export const ADMIN_PAGE_SIZE = 50;

/** One page of a list: the rows and where the next page starts (null on the last page). */
export type AdminPage<T> = Page<T[]>;

// The limit and offset query for one page.
const pageQuery = (offset: number) => ({ limit: ADMIN_PAGE_SIZE, offset });

/** One page of users, filtered on the server by role and account status (a queue filtered in the app lost everyone past
 * the first page). The API has no name search, so the screen searches the pages it has loaded. */
export function fetchProfilesPage(
  filter: { role?: Role; accountStatus?: Profile['account_status'] },
  offset: number,
): Promise<AdminPage<Profile>> {
  return apiFetchPage('/api/v1/admin/users', {
    query: { role: filter.role, account_status: filter.accountStatus, ...pageQuery(offset) },
  });
}

// logAdminAction moved server-side entirely (backend/app/common/audit_log.py) — every
// mutation below writes its own audit_logs row as part of the same backend request, so there's
// no separate client-side call left to make.

/** No `actorId` param — the acting admin is derived from the verified session token. */
export async function setProfileSuspended(id: string, isSuspended: boolean): Promise<void> {
  await apiFetch(`/api/v1/admin/users/${id}/suspend`, { method: 'PATCH', body: { is_suspended: isSuspended } });
}

/** Takes only the profile id — the backend reads the real current role itself (for the audit
 * log's "previous state") rather than trusting whatever a possibly-stale client object claims. */
export async function updateUserRole(profileId: string, newRole: Role): Promise<void> {
  await apiFetch(`/api/v1/admin/users/${profileId}/role`, { method: 'PATCH', body: { role: newRole } });
}

/**
 * Decides a submitted dealer application (A3a, A3b; SRDS §8, §12). The decision and its audit row are one database
 * transaction. A rejection's reason is what the dealer reads on their Application Status screen and
 * in the email sent after the decision; `email_delivered` says whether that email went out.
 */
export async function decideDealerApplication(
  profileId: string,
  status: 'approved' | 'rejected',
  reason?: string,
): Promise<ApplicationDecision> {
  return apiFetch(`/api/v1/admin/users/${profileId}/account-status`, {
    method: 'PATCH',
    body: { status, reason: reason?.trim() || null },
  });
}

// Reads one page of abuse reports, optionally by status.
export function fetchReportsPage(status: ReportStatus | undefined, offset: number): Promise<AdminPage<ReportWithReporter>> {
  return apiFetchPage('/api/v1/admin/reports', { query: { status, ...pageQuery(offset) } });
}

// Marks a report resolved with the admin's notes.
export async function resolveReport(reportId: string, notes: string | null): Promise<void> {
  await apiFetch(`/api/v1/admin/reports/${reportId}/resolve`, { method: 'PATCH', body: { notes } });
}

// Marks a report dismissed with the admin's notes.
export async function dismissReport(reportId: string, notes: string | null): Promise<void> {
  await apiFetch(`/api/v1/admin/reports/${reportId}/dismiss`, { method: 'PATCH', body: { notes } });
}

export interface FetchAuditLogsParams {
  targetEntity?: string;
  actorId?: string;
  /** One SRDS §51 event name, from fetchAuditEvents. */
  action?: string;
}

/**
 * Newest first. The API filters by one `target_entity`, one actor and one SRDS §51 event name (`action`, from
 * fetchAuditEvents); nothing else.
 */
export function fetchAuditLogsPage(
  { targetEntity, actorId, action }: FetchAuditLogsParams,
  offset: number,
): Promise<AdminPage<AuditLogEntryWithActor>> {
  return apiFetchPage('/api/v1/admin/audit-logs', {
    query: { target_entity: targetEntity, actor_id: actorId, action, ...pageQuery(offset) },
  });
}

/** Platform-wide order overview: every order, not scoped to the caller, or only the disputed or the overdue ones (open and
 * unmoved for days). Admin-only. */
export function fetchOrdersPage(offset: number, status?: 'disputed', overdue?: boolean): Promise<AdminPage<OrderWithItems>> {
  return apiFetchPage('/api/v1/admin/orders', { query: { status, overdue, ...pageQuery(offset) } });
}

/** Every listing for moderation, hidden and sold ones too. The route belongs to the marketplace API (admin-only there). */
export function fetchModerationListingsPage(offset: number): Promise<AdminPage<ListingWithRelations>> {
  return apiFetchPage('/api/v1/marketplace/listings/moderation', { query: pageQuery(offset) });
}

// ---- categories (SRDS §8; D21). The routes belong to the marketplace API (admin-only there); the writes are audited as
// category_changed by the database (BR-15), a name_ur change too. Typed here until zl-backend-core regenerates the client.

/** One page of the raw category list: the bilingual edit form's source, so Rename is filled from the raw English name,
 * never from a name translated for the console's language. */
export function fetchAdminCategoriesPage(offset: number): Promise<AdminPage<AdminCategory>> {
  return apiFetchPage('/api/v1/marketplace/admin/categories', { query: pageQuery(offset) });
}

// Creates a category with both names.
export async function createAdminCategory(input: CategoryInput): Promise<AdminCategory> {
  return apiFetch('/api/v1/marketplace/categories', { method: 'POST', body: input });
}

// Changes a category's names (the slug and icon are sent unchanged).
export async function updateAdminCategory(id: string, input: CategoryUpdateInput): Promise<AdminCategory> {
  return apiFetch(`/api/v1/marketplace/categories/${id}`, { method: 'PATCH', body: input });
}

/** The SRDS §51 event names with the label the audit screen shows for each; the audit filter's options. */
export async function fetchAuditEvents(): Promise<AuditEventNameEntry[]> {
  return apiFetch('/api/v1/admin/audit-events');
}

/** What waits for the admin (SRDS §14): the counts behind the Overview's queue tiles. */
export async function fetchAdminQueues(): Promise<AdminQueues> {
  return apiFetch('/api/v1/admin/queues');
}

export interface AdminOrderDetail {
  order: AdminOrder;
  history: OrderStatusHistoryEntry[];
  payment: Awaited<ReturnType<typeof fetchPaymentByOrderId>>;
}

/** One order as the admin reads it, with its status history and payment; the order routes let an admin read every order. */
export async function fetchOrderForAdmin(orderId: string): Promise<AdminOrderDetail> {
  const [order, history, payment] = await Promise.all([
    apiFetch<AdminOrder>(`/api/v1/orders/${orderId}`),
    apiFetch<OrderStatusHistoryEntry[]>(`/api/v1/orders/${orderId}/status-history`),
    fetchPaymentByOrderId(orderId),
  ]);
  return { order, history, payment };
}

/**
 * Cancels an order that has not left the seller (pending, confirmed, processing or ready; SRDS §14). Needs a second
 * factor; the reason is stored on the order for both parties to read and the API writes the audit entry (BR-15).
 */
export async function cancelOrderAsAdmin(orderId: string, reason: string): Promise<AdminOrder> {
  return apiFetch(`/api/v1/admin/orders/${orderId}/cancel`, { method: 'POST', body: { reason } });
}

/**
 * Settles a disputed order (SRDS §14). The platform holds no money (BR-11): "refunded" records the outcome, and any
 * refund is paid by the seller to the buyer off the platform. The API writes the audit entry as
 * "Order Administrative Action" (BR-15). The order status route is the one the API offers for it. The reason is
 * required (422 without it) and stored on the order as `admin_action_reason`, for the buyer and the seller to read.
 */
export async function resolveDisputeAsAdmin(orderId: string, outcome: DisputeOutcome, reason: string): Promise<void> {
  return apiFetch(`/api/v1/orders/${orderId}/status`, { method: 'PATCH', body: { to: outcome, reason } });
}

// ---- consultations (SRDS §14). Moderation is audited by the API (BR-15).

// Lists consultations, optionally by status and age.
export async function fetchConsultationsForAdmin(
  filter: { status?: ConsultationStatus; olderThanDays?: number } = {},
): Promise<ConsultationWithRelations[]> {
  return apiFetch('/api/v1/admin/consultations', {
    query: { status: filter.status, older_than_days: filter.olderThanDays },
  });
}

// Reads one consultation for the admin.
export async function fetchConsultationForAdmin(consultationId: string): Promise<ConsultationDetail> {
  return apiFetch(`/api/v1/admin/consultations/${consultationId}`);
}

// Closes or cancels a consultation with a reason.
export async function moderateConsultation(consultationId: string, body: ModerateConsultationRequest): Promise<ConsultationDetail> {
  return apiFetch(`/api/v1/admin/consultations/${consultationId}/moderate`, { method: 'PATCH', body });
}

// ---- reviews (SRDS §14). An admin hides a review with a reason, or restores it; nothing is deleted. Both are
// audited by the API (BR-15).

// Reads the reviews for moderation.
export async function fetchReviewsForModeration(): Promise<ReviewWithBuyer[]> {
  return apiFetch('/api/v1/reviews/admin', { query: { include_hidden: true } });
}

// Hides a review with a reason.
export async function hideReview(reviewId: string, reason: string): Promise<Review> {
  return apiFetch(`/api/v1/reviews/${reviewId}/hide`, { method: 'PATCH', body: { reason } });
}

// Restores a hidden review.
export async function restoreReview(reviewId: string): Promise<Review> {
  return apiFetch(`/api/v1/reviews/${reviewId}/restore`, { method: 'PATCH' });
}

// ---- dealer applications (A3b; SRDS §12)

export interface DealerApplicationForAdmin {
  id: string;
  full_name: string;
  phone: string | null;
  account_status: 'pending' | 'approved' | 'rejected';
  account_status_reason: string | null;
  application_submitted_at: string | null;
  created_at: string;
  dealer_profile: {
    business_name: string;
    business_type: BusinessType;
    registration_number: string;
    business_address: string;
    country: string;
    province: string;
    city: string;
  } | null;
  dealer_documents: ApplicationDocument[];
}

/** The dealer queue: submitted applications in the order they came in (pending), or those decided either way. */
export async function fetchDealerApplications(
  status: DealerApplicationForAdmin['account_status'],
): Promise<DealerApplicationForAdmin[]> {
  return apiFetch('/api/v1/admin/dealer-applications', { query: { status } });
}

// Reads one dealer's application.
export async function fetchDealerApplication(dealerId: string): Promise<DealerApplicationForAdmin> {
  return apiFetch(`/api/v1/admin/dealer-applications/${dealerId}`);
}

/** A ten-minute link to one of the dealer's documents; the server finds the file from the document's own row. */
export async function resolveDealerDocumentUrl(dealerId: string, documentId: string): Promise<string> {
  const { url } = await apiFetch<{ url: string }>(`/api/v1/admin/dealer-applications/${dealerId}/documents/${documentId}/url`);
  return url;
}

// ---- required documents (A3b; SRDS §7: configurable). Every change is audited by the database (BR-15).

// Reads every required-document entry, both languages raw.
export async function fetchAllRequiredDocuments(): Promise<AdminRequiredDocument[]> {
  return apiFetch('/api/v1/admin/required-documents');
}

// Creates a required-document entry.
export async function createRequiredDocument(input: RequiredDocumentInput): Promise<AdminRequiredDocument> {
  return apiFetch('/api/v1/admin/required-documents', { method: 'POST', body: input });
}

// Updates a required-document entry.
export async function updateRequiredDocument(
  id: string,
  changes: RequiredDocumentUpdate,
): Promise<AdminRequiredDocument> {
  return apiFetch(`/api/v1/admin/required-documents/${id}`, { method: 'PATCH', body: changes });
}

// ---- AI module (A6; SRDS §37). Every write is audited by the API as "AI Configuration Changed" (BR-15, SRDS §51).

/** Scan, failure, low-confidence and referral counts for the recent window. Counts only: no image, no farmer. */
export async function fetchAiActivity(): Promise<AiActivity> {
  return apiFetch('/api/v1/admin/ai-activity');
}

// Reads every disease knowledge entry.
export async function fetchDiseaseKnowledge(): Promise<DiseaseKnowledgeEntry[]> {
  return apiFetch('/api/v1/admin/disease-knowledge');
}

// Reads one disease knowledge entry by class label.
export async function fetchDiseaseKnowledgeEntry(classLabel: string): Promise<DiseaseKnowledgeEntry> {
  return apiFetch(`/api/v1/admin/disease-knowledge/${encodeURIComponent(classLabel)}`);
}

/** An edit; the server sends a reviewed entry back to pending review, so a changed text is never shown as reviewed. */
export async function updateDiseaseKnowledge(classLabel: string, changes: DiseaseKnowledgeUpdate): Promise<DiseaseKnowledgeEntry> {
  return apiFetch(`/api/v1/admin/disease-knowledge/${encodeURIComponent(classLabel)}`, { method: 'PATCH', body: changes });
}

/** Records that a qualified agronomist reviewed the English text; the server stamps who and when from the session. */
export async function reviewDiseaseKnowledge(classLabel: string): Promise<DiseaseKnowledgeEntry> {
  return apiFetch(`/api/v1/admin/disease-knowledge/${encodeURIComponent(classLabel)}/review`, { method: 'POST' });
}

/** Records that the Urdu advice was reviewed in its own right (D21, BR-13); a 409 while there is no Urdu advisory. The
 * audit row names the admin (BR-15). */
export async function reviewDiseaseKnowledgeUrdu(classLabel: string): Promise<DiseaseKnowledgeEntry> {
  return apiFetch(`/api/v1/admin/disease-knowledge/${encodeURIComponent(classLabel)}/review-urdu`, { method: 'POST' });
}
