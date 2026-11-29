"""Admin request and response models for the admin API."""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StringConstraints, model_validator

from app.common.audit_events import AuditEvent
from app.common.schemas import RequiredDocument

Role = Literal["admin", "expert", "dealer", "farmer", "buyer"]
# D19: there is one admin, made by the system; a role change never makes or unmakes an admin.
AssignableRole = Literal["expert", "dealer", "farmer", "buyer"]
ReportStatus = Literal["open", "investigating", "resolved", "dismissed"]
AccountStatus = Literal["pending", "approved", "rejected"]


# A user profile as the admin sees it.
class Profile(BaseModel):
    id: str
    role: Role
    full_name: str
    phone: str | None
    avatar_url: str | None
    location: str | None
    country: str | None
    province: str | None
    city: str | None
    village: str | None
    street: str | None
    is_suspended: bool
    account_status: AccountStatus = "approved"
    account_status_reason: str | None = None
    account_status_changed_at: str | None = None
    created_at: str
    updated_at: str


# Platform totals for the dashboard.
class PlatformStats(BaseModel):
    total_users: int
    users_by_role: dict[str, int]
    total_listings: int
    total_orders: int


# Body to suspend or reactivate a user.
class SuspendUserRequest(BaseModel):
    is_suspended: bool


# Body to change a user's role (never to admin).
class UpdateUserRoleRequest(BaseModel):
    role: AssignableRole


# The person who filed a report.
class ReporterRef(BaseModel):
    id: str
    full_name: str


# An abuse report.
class Report(BaseModel):
    id: str
    reporter_id: str
    target_type: str
    target_id: str
    reason: str
    status: ReportStatus
    resolution_notes: str | None
    resolved_by: str | None
    resolved_at: str | None
    created_at: str


# A report with its reporter.
class ReportWithReporter(Report):
    reporter: ReporterRef | None = None


# Body to resolve or dismiss a report, with optional notes.
class ResolveReportRequest(BaseModel):
    notes: str | None = None


# The person who did an audited action.
class ActorRef(BaseModel):
    id: str
    full_name: str


# The audit filter accepts only an SRDS §51 event name (BR-15): the AuditEvent literal, which mirrors the
# audit_event_names rows the migrations insert. A made-up name is a 422 instead of a silent empty page that reads as
# "nothing happened". A historic row under an unmapped pre-§51 name (20261023080000_admin_moderation.sql) stays in the
# unfiltered log; it is not offered as a filter.
AuditEventName = AuditEvent


class AuditEventNameEntry(BaseModel):
    """One audit event name and the label the audit screen shows for it (SRDS §51)."""

    name: str
    label: str


# One audit-log row with its actor and readable label.
class AuditLogEntryWithActor(BaseModel):
    id: str
    actor_id: str | None
    action: str
    # The §51 label of `action`, from audit_event_names, so the app shows the database's own words (BR-15).
    action_label: str
    target_entity: str
    target_id: str | None
    previous_state: dict | None
    new_state: dict | None
    metadata: dict | None
    created_at: str
    actor: ActorRef | None = None


class AdminQueues(BaseModel):
    """What waits for the admin (SRDS §14), from admin_queue_counts(): submitted dealer and expert applications, open or
    investigating reports, disputed orders, and consultations open for over a week without an outcome."""

    pending_dealer_applications: int
    pending_expert_applications: int
    open_reports: int
    disputed_orders: int
    stale_consultations: int


class DecideAccountRequest(BaseModel):
    """An admin's decision on a pending dealer (SRDS §8, §12). A rejection carries the reason the applicant will read
    on their Application Status screen, so it must say something (decide_account_status() enforces the same)."""

    status: Literal["approved", "rejected"]
    reason: str | None = Field(default=None, max_length=1000)

    # Refuses a rejection without a reason of at least 10 characters.
    @model_validator(mode="after")
    def _rejection_has_reason(self) -> "DecideAccountRequest":
        if self.status == "rejected" and len((self.reason or "").strip()) < 10:
            raise ValueError("A rejection needs a reason of at least 10 characters")
        return self


class AdminRequiredDocument(RequiredDocument):
    """A required-document entry as the admin edits it: the English and the Urdu text side by side, raw (D21). The
    applicant's read (`RequiredDocument`) carries one language, picked by the request; the admin's edit form needs both,
    so this read is never translated. A null Urdu value means "not translated yet": the applicant sees the English."""

    label_ur: str | None = None
    description_ur: str | None = None


def _blank_is_none(value: object) -> object:
    """An empty or all-space Urdu value means "not translated": the admin cleared the field, and the reads then fall
    back to English (D21). The same rule as a category's and a unit's Urdu name (marketplace and reference_data)."""
    return None if isinstance(value, str) and not value.strip() else value


def _at_least_two_letters(value: str | None) -> str | None:
    # After trimming, outside the published schema: a `minLength` there would contradict accepting "" (stored as null).
    if value is not None and len(value) < 2:
        raise ValueError("label_ur needs at least 2 characters, or leave it empty to clear it")
    return value


# The Urdu label and description of a required document, trimmed, blank stored as null, within the database's own
# limits (required_documents_label_ur_check: 2 to 120 characters once trimmed; description_ur: at most 500), so a
# value the check would refuse is a 422 here rather than a 500.
UrduDocumentLabel = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None,
    BeforeValidator(_blank_is_none),
    AfterValidator(_at_least_two_letters),
]
UrduDocumentDescription = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None,
    BeforeValidator(_blank_is_none),
]


class RequiredDocumentInput(BaseModel):
    """A new document applicants of a role are asked for (SRDS §7: configurable). `code` is a stable machine name."""

    role: Literal["dealer", "expert"]
    code: str = Field(pattern=r"^[a-z][a-z0-9_]{1,49}$")
    label: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    label_ur: UrduDocumentLabel = None
    description_ur: UrduDocumentDescription = None
    is_required: bool = True
    sort_order: int = 0


class RequiredDocumentUpdate(BaseModel):
    """A change to one entry. It is never deleted, only retired (`active: false`): sent documents point at it."""

    label: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    # null, empty or all-space clears the translation (stored as null).
    label_ur: UrduDocumentLabel = None
    description_ur: UrduDocumentDescription = None
    is_required: bool | None = None
    active: bool | None = None
    sort_order: int | None = None


# --- AI activity and the disease knowledge base (A6; SRDS §37)


class AiActivityDay(BaseModel):
    """One UTC day of the activity window."""

    date: str  # ISO date, YYYY-MM-DD
    scans: int
    failed: int
    low_confidence: int
    referrals: int


class AiActivity(BaseModel):
    """The AI module at a glance for the last `window_days` days (SRDS §37). Counts only; no image, no farmer."""

    window_days: int
    since: str
    scans: int
    failed: int
    predicted: int
    # A predicted scan whose confidence is under LOW_CONFIDENCE_THRESHOLD: the report tells the farmer to ask an expert.
    low_confidence: int
    # low_confidence / predicted, 0.0 when nothing was predicted.
    low_confidence_share: float
    # Consultations opened from a scan (consultations.disease_case_id set): AI results routed to an expert (BR-13).
    referrals: int
    days: list[AiActivityDay]


ReviewStatus = Literal["pending_review", "reviewed"]


class DiseaseKnowledgeEntry(BaseModel):
    """One disease knowledge entry with both languages raw, each with its own review state (D21, BR-13). The Urdu text
    is a translation an agronomist signs off on its own, so `review_status_ur` is independent of `review_status`. A
    null Urdu value means "not translated yet", and the farmer's report falls back to the English."""

    class_label: str
    crop: str
    disease: str
    is_healthy: bool
    symptoms: list[str]
    treatment: list[str]
    precautions: list[str]
    advisory: str
    review_status: ReviewStatus
    reviewed_by: str | None
    reviewed_at: str | None
    crop_ur: str | None = None
    disease_ur: str | None = None
    symptoms_ur: list[str] = []
    treatment_ur: list[str] = []
    precautions_ur: list[str] = []
    advisory_ur: str | None = None
    review_status_ur: ReviewStatus = "pending_review"
    updated_at: str


# The Urdu advice is stored trimmed (D21): a padded value would be saved as sent and read back with its spaces.
# Blank text is still refused (the C1 checks); null clears a field. Each list line is trimmed too, before the
# blank-line check.
UrduLines = list[Annotated[str, StringConstraints(strip_whitespace=True)]] | None


class DiseaseKnowledgeUpdate(BaseModel):
    """An admin's edit of one entry. class_label is the model's own label and is_healthy follows from it, so neither
    is editable; the review states (`review_status`, `review_status_ur`) change only through the two review routes.

    The Urdu fields keep the English limits (the C1 checks, 20261126080000). A null Urdu text field clears that
    translation, and an empty Urdu list clears a list, so the report falls back to the English again."""

    crop: str | None = Field(default=None, min_length=1, max_length=120)
    disease: str | None = Field(default=None, min_length=1, max_length=200)
    symptoms: list[str] | None = Field(default=None, max_length=30)
    treatment: list[str] | None = Field(default=None, max_length=30)
    precautions: list[str] | None = Field(default=None, max_length=30)
    advisory: str | None = Field(default=None, min_length=1, max_length=4000)
    crop_ur: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)] | None = None
    disease_ur: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    symptoms_ur: UrduLines = Field(default=None, max_length=30)
    treatment_ur: UrduLines = Field(default=None, max_length=30)
    precautions_ur: UrduLines = Field(default=None, max_length=30)
    advisory_ur: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)] | None = None

    # Refuses blank text and blank list lines, in either language.
    @model_validator(mode="after")
    def _no_blank_text(self) -> "DiseaseKnowledgeUpdate":
        # The table's checks reject a blank crop, disease or advisory, English or Urdu; saying so here gives a 422
        # instead of a 500.
        for name in ("crop", "disease", "advisory", "crop_ur", "disease_ur", "advisory_ur"):
            value = getattr(self, name)
            if value is not None and not value.strip():
                raise ValueError(f"{name} cannot be blank")
        for name in ("symptoms", "treatment", "precautions", "symptoms_ur", "treatment_ur", "precautions_ur"):
            items = getattr(self, name)
            # The list columns are NOT NULL (an empty list is "no lines"), so a null sent on purpose is a 422.
            if items is None and name in self.model_fields_set:
                raise ValueError(f"{name} cannot be null; send an empty list to clear it")
            if items is not None and any(not item.strip() or len(item) > 1000 for item in items):
                raise ValueError(f"every {name} line needs text, up to 1000 characters")
        return self
