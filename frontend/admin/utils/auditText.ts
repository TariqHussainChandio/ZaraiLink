// Admin: turns raw audit-log rows into plain-English sentences for the audit screen.
import { ROLE_LABELS, type Role } from '../../common/constants/roles';
import { statusMeta, type StatusKind } from '../../common/constants/status';
import type { AuditLogEntryWithActor } from '../types/audit';
import { adminText } from '../i18n/translations';

/** The audit log in plain words (AD-07, SRDS §51), in the admin's language (D21): every word is read through
 * adminText when a row is described, never at import, and each sentence is one translated key, because Urdu puts the
 * verb last and pieces joined in English order would read wrongly. In English: "Sana approved a dealer application", not `dealer_application_approved`,
 * and "Listed → Hidden" from the old and new state, not JSON. The API sends no name for the item acted on (only its table
 * and id), so a sentence names the kind of item and the detail sheet shows its short id.
 *
 * Since A7 every action is one of the SRDS §51 event names (`audit_event_names`); the database trigger that writes the row
 * says which kind of change it was in `metadata.change` (create, update, delete, hide, restore, cancel, resolve_dispute,
 * close), and older rows renamed to a §51 name keep their old name there. */

interface AuditChange {
  label: string;
  /** Null when the entry records only the new value (a creation, or a patch). */
  from: string | null;
  to: string;
}

export interface AuditDescription {
  sentence: string;
  /** What the item is, for the detail sheet: "Account", "Listing" (translated). */
  item: string;
  changes: AuditChange[];
  reason: string | null;
}

// The item kinds and field names with a word of their own; each is a key under `audit.item` / `audit.field` (D21). Any
// other table or field reads as its own name in words (sentenceCase), in either language.
const ITEM_KEYS = new Set([
  'profiles',
  'auth.users',
  'listings',
  'reports',
  'order',
  'orders',
  'reviews',
  'messages',
  'categories',
  'required_documents',
  'units',
  'currencies',
  'consultations',
  'disease_knowledge',
]);

// D21: the Urdu columns an admin edits (names, labels, the Urdu disease advice and its own review) read as words too.
const FIELD_KEYS = new Set([
  'role',
  'account_status',
  'is_suspended',
  'status',
  'name',
  'label',
  'email',
  'description',
  'is_required',
  'active',
  'code',
  'symbol',
  'applies_to',
  'hidden_at',
  'name_ur',
  'label_ur',
  'description_ur',
  'review_status',
  'review_status_ur',
  'crop',
  'disease',
  'symptoms',
  'treatment',
  'precautions',
  'advisory',
  'crop_ur',
  'disease_ur',
  'symptoms_ur',
  'treatment_ur',
  'precautions_ur',
  'advisory_ur',
]);

// i18next reads a dot as a key separator, so a table name such as auth.users is looked up with an underscore.
const itemLabel = (entity: string) =>
  ITEM_KEYS.has(entity) ? adminText(`audit.item.${entity.replace('.', '_')}`) : sentenceCase(entity);
const fieldLabel = (key: string) => (FIELD_KEYS.has(key) ? adminText(`audit.field.${key}`) : sentenceCase(key));

// Not worth a line: the item's own id, bookkeeping, and fields a person never typed or that the sentence already carries.
// The reasons are shown on their own line (reasonOf), so they are not repeated as a change.
const HIDDEN_FIELDS = new Set([
  'id',
  'created_at',
  'updated_at',
  'account_status_reason',
  'hidden_reason',
  'admin_action_reason',
  'moderation_reason',
  'sort_order',
  'slug',
  'icon',
]);

// Turns snake_case into a capitalised phrase: 'open_report' -> 'Open report'.
const sentenceCase = (value: string) => {
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const STATUS_KIND_BY_ENTITY: Record<string, StatusKind> = {
  listings: 'listing',
  reports: 'report',
  order: 'order',
  orders: 'order',
  consultations: 'consultation',
};

// Shows one recorded field value in plain words (status labels, Yes/No, None), in the admin's language.
function formatValue(entity: string, key: string, value: unknown): string {
  const word = (name: string) => adminText(`audit.value.${name}`);
  if (key === 'hidden_at') return word(value ? 'hidden' : 'shown');
  if (value === null || value === undefined || value === '') return word('none');
  if (key === 'role' && typeof value === 'string' && value in ROLE_LABELS) return ROLE_LABELS[value as Role];
  if (key === 'account_status') return statusMeta('application', String(value)).label;
  if (key === 'review_status' || key === 'review_status_ur') return statusMeta('knowledge', String(value)).label;
  if (key === 'is_suspended') return word(value ? 'suspended' : 'active');
  if (key === 'active') return word(value ? 'yes' : 'no');
  if (key === 'is_required') return word(value ? 'required' : 'optional');
  if (key === 'status') {
    const kind = STATUS_KIND_BY_ENTITY[entity];
    return kind ? statusMeta(kind, String(value)).label : sentenceCase(String(value));
  }
  if (typeof value === 'boolean') return word(value ? 'yes' : 'no');
  if (Array.isArray(value)) return value.join('; ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

// Lists the fields that changed between the old and new state.
function changesOf(entry: AuditLogEntryWithActor): AuditChange[] {
  const before = entry.previous_state ?? null;
  const after = entry.new_state ?? null;
  const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])).filter(k => !HIDDEN_FIELDS.has(k));
  const changes: AuditChange[] = [];
  for (const key of keys) {
    const was = before ? before[key] : undefined;
    const now = after ? after[key] : undefined;
    // With both states recorded, only what differs is a change; with one, everything it holds is.
    if (before && after && JSON.stringify(was) === JSON.stringify(now)) continue;
    if (!after && before) continue;
    changes.push({
      label: fieldLabel(key),
      from: before && key in before ? formatValue(entry.target_entity, key, was) : null,
      to: formatValue(entry.target_entity, key, now),
    });
  }
  return changes;
}

// Finds the admin's reason in the metadata or the new state, if any.
function reasonOf(entry: AuditLogEntryWithActor): string | null {
  const meta = entry.metadata ?? {};
  for (const key of ['reason', 'notes']) {
    const value = meta[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  for (const key of ['account_status_reason', 'hidden_reason', 'admin_action_reason', 'moderation_reason']) {
    const fromState = entry.new_state?.[key];
    if (typeof fromState === 'string' && fromState.trim()) return fromState.trim();
  }
  return null;
}

/** What kind of change the trigger recorded: `metadata.change`, else read from which states are present. */
function changeOf(entry: AuditLogEntryWithActor): string {
  const recorded = entry.metadata?.change;
  if (typeof recorded === 'string') return recorded;
  if (!entry.previous_state && entry.new_state) return 'create';
  if (entry.previous_state && !entry.new_state) return 'delete';
  return 'update';
}

/** One sentence: its key under `audit.sentence` and what fills it, besides `who`. */
interface Sentence {
  key: string;
  values?: Record<string, string>;
}

// Which sentence an entry reads as, e.g. 'dealerApplication_approved'.
function sentenceOf(entry: AuditLogEntryWithActor): Sentence {
  const application = /^(dealer|expert)_application_(approved|rejected)$/.exec(entry.action);
  if (application) return { key: `${application[1]}Application_${application[2]}` };
  const named = (typeof entry.new_state?.name === 'string' && entry.new_state.name) || (typeof entry.new_state?.label === 'string' && entry.new_state.label) || null;
  const change = changeOf(entry);
  // A create, update or delete of a settings row ("create_category" on rows renamed in A7).
  const kind = /create/.test(change) ? 'create' : /delete/.test(change) ? 'delete' : 'update';
  const withName = (key: string): Sentence => (named ? { key: `${key}Named`, values: { name: named } } : { key });
  switch (entry.action) {
    case 'user_suspended':
    case 'user_reactivated':
    case 'user_role_changed':
    case 'report_resolved':
    case 'report_dismissed':
    case 'report_updated':
    case 'message_redacted':
    case 'admin_email_changed':
    case 'account_self_deleted':
      return { key: entry.action };
    case 'product_moderated': {
      const status = entry.new_state?.status;
      return { key: status === 'inactive' ? 'listingHidden' : status === 'active' ? 'listingRestored' : 'listingChanged' };
    }
    case 'review_moderated':
      return { key: change === 'restore' ? 'reviewRestored' : change === 'hide' ? 'reviewHidden' : 'reviewModerated' };
    case 'order_administrative_action':
      if (change === 'cancel') return { key: 'orderCancelled' };
      if (change === 'resolve_dispute' || change === 'resolve_order_dispute') return { key: 'orderDisputeSettled' };
      return { key: 'orderActedOn' };
    case 'consultation_moderated':
      return { key: change === 'close' ? 'consultationClosed' : change === 'cancel' ? 'consultationCancelled' : 'consultationModerated' };
    case 'category_changed':
      if (kind === 'create') return withName('categoryAdded');
      if (kind === 'delete') return { key: 'categoryDeleted' };
      return named ? { key: 'categoryRenamed', values: { name: named } } : { key: 'categoryChanged' };
    case 'reference_data_changed':
      return { key: `referenceData_${kind}`, values: { list: entry.target_entity } };
    case 'required_document_changed':
      return withName(kind === 'create' ? 'requiredDocumentAdded' : 'requiredDocumentChanged');
    case 'ai_configuration_changed':
      // D21: the Urdu advice is reviewed on its own route, which the trigger records as an edit of review_status_ur.
      if (change === 'review') return { key: 'diseaseAdviceReviewed' };
      if (entry.new_state?.review_status_ur === 'reviewed') return { key: 'diseaseAdviceUrduReviewed' };
      return { key: 'diseaseAdviceChanged' };
    default:
      // A name outside this list still reads as words: the API's own §51 label, else the name itself.
      return { key: 'other', values: { label: (entry.action_label || sentenceCase(entry.action)).toLowerCase() } };
  }
}

// Builds the full plain-language description of one audit entry.
export function describeAudit(entry: AuditLogEntryWithActor): AuditDescription {
  const who = entry.actor?.full_name || adminText('audit.system');
  const { key, values } = sentenceOf(entry);
  return {
    sentence: adminText(`audit.sentence.${key}`, { who, ...values }),
    item: itemLabel(entry.target_entity),
    changes: changesOf(entry),
    reason: reasonOf(entry),
  };
}

/** "Under review → Approved" for a single recorded change, for the line under a row's sentence. */
export function changeSummary(description: AuditDescription): string | null {
  const [first] = description.changes;
  return first && first.from !== null ? `${first.from} → ${first.to}` : null;
}
