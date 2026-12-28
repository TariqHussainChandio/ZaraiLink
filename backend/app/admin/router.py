"""Admin routes: users, approvals, moderation, reports, AI knowledge and the audit log (BR-15)."""

from fastapi import APIRouter, Depends

from app.admin import service
from app.admin.schemas import (
    AccountStatus,
    AdminQueues,
    AdminRequiredDocument,
    AiActivity,
    AuditEventName,
    AuditEventNameEntry,
    AuditLogEntryWithActor,
    DecideAccountRequest,
    DiseaseKnowledgeEntry,
    DiseaseKnowledgeUpdate,
    PlatformStats,
    Profile,
    ReportWithReporter,
    RequiredDocumentInput,
    RequiredDocumentUpdate,
    ResolveReportRequest,
    Role,
    SuspendUserRequest,
    UpdateUserRoleRequest,
)
from app.auth.dependencies import AuthenticatedUser, require_admin
from app.common.language import Language, get_language
from app.common.orders.schemas import OrderStatus, OrderWithItems
from app.common.pagination import Page, paginate
from app.common.schemas import AccountDecision, SignedUrl
from app.dealer.schemas import DealerApplicationForAdmin

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

# Every route in this router is require_admin, no exceptions.


# Returns the platform totals for the dashboard.
@router.get("/stats", response_model=PlatformStats)
async def get_platform_stats(user: AuthenticatedUser = Depends(require_admin)) -> dict:
    return await service.fetch_platform_stats(user)


@router.get("/queues", response_model=AdminQueues)
async def get_admin_queues(user: AuthenticatedUser = Depends(require_admin)) -> dict:
    """The moderation queue counts for the dashboard (SRDS §14). A read, so no audit row."""
    return await service.fetch_queue_counts(user)


# Lists users, optionally by role and account status, a page at a time.
@router.get("/users", response_model=list[Profile])
async def list_users(
    role: Role | None = None,
    account_status: AccountStatus | None = None,
    user: AuthenticatedUser = Depends(require_admin),
    page: Page = Depends(paginate),
) -> list[dict]:
    return page.finish(await service.fetch_all_profiles(user, role, account_status))


# Suspends or reactivates a user (audited, BR-15).
@router.patch("/users/{profile_id}/suspend", status_code=204)
async def suspend_user(
    profile_id: str, request: SuspendUserRequest, user: AuthenticatedUser = Depends(require_admin)
) -> None:
    await service.set_profile_suspended(user, profile_id, request.is_suspended)


# Changes a user's role (audited, BR-15).
@router.patch("/users/{profile_id}/role", status_code=204)
async def change_user_role(
    profile_id: str, request: UpdateUserRoleRequest, user: AuthenticatedUser = Depends(require_admin)
) -> None:
    await service.update_user_role(user, profile_id, request.role)


# Approves or rejects a dealer application (audited, BR-15).
@router.patch("/users/{profile_id}/account-status", response_model=AccountDecision)
async def decide_dealer_application(
    profile_id: str, request: DecideAccountRequest, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.decide_dealer_application(user, profile_id, request.status, request.reason)


@router.get("/dealer-applications", response_model=list[DealerApplicationForAdmin])
async def list_dealer_applications(
    status: AccountStatus = "pending",
    user: AuthenticatedUser = Depends(require_admin),
    page: Page = Depends(paginate),
    language: Language = Depends(get_language),
) -> list[dict]:
    """The dealer queue (SRDS §12): submitted applications waiting for a decision, oldest first, by default. Crop names
    follow the admin's language (D21); the read fills no edit form."""
    return page.finish(await service.fetch_dealer_applications(user, status, language))


# Returns one dealer application.
@router.get("/dealer-applications/{dealer_id}", response_model=DealerApplicationForAdmin)
async def get_dealer_application(
    dealer_id: str, user: AuthenticatedUser = Depends(require_admin), language: Language = Depends(get_language)
) -> dict:
    return await service.fetch_dealer_application(user, dealer_id, language)


@router.get("/dealer-applications/{dealer_id}/documents/{document_id}/url", response_model=SignedUrl)
async def get_dealer_document_url(
    dealer_id: str, document_id: str, user: AuthenticatedUser = Depends(require_admin)
) -> SignedUrl:
    """A ten-minute link to one of the dealer's documents, so the admin inspects it before deciding (SRDS §12)."""
    return SignedUrl(url=await service.dealer_document_url(user, dealer_id, document_id))


# Lists every required-document entry, English and Urdu raw: the source of the admin's bilingual edit form (D21), so it
# never follows the request language.
@router.get("/required-documents", response_model=list[AdminRequiredDocument])
async def list_required_documents(user: AuthenticatedUser = Depends(require_admin)) -> list[dict]:
    return await service.fetch_required_documents(user)


# Creates a required-document entry (audited, BR-15).
@router.post("/required-documents", response_model=AdminRequiredDocument, status_code=201)
async def create_required_document(
    request: RequiredDocumentInput, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.create_required_document(user, request.model_dump())


# Updates or retires a required-document entry (audited, BR-15).
@router.patch("/required-documents/{document_id}", response_model=AdminRequiredDocument)
async def update_required_document(
    document_id: str, request: RequiredDocumentUpdate, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    return await service.update_required_document(user, document_id, request.model_dump(exclude_unset=True))


# Lists abuse reports, optionally by status.
@router.get("/reports", response_model=list[ReportWithReporter])
async def list_reports(
    status: str | None = None, user: AuthenticatedUser = Depends(require_admin), page: Page = Depends(paginate)
) -> list[dict]:
    return page.finish(await service.fetch_reports(user, status))


# Resolves a report (audited, BR-15).
@router.patch("/reports/{report_id}/resolve", status_code=204)
async def resolve_report(
    report_id: str, request: ResolveReportRequest, user: AuthenticatedUser = Depends(require_admin)
) -> None:
    await service.resolve_report(user, report_id, request.notes)


# Dismisses a report (audited, BR-15).
@router.patch("/reports/{report_id}/dismiss", status_code=204)
async def dismiss_report(
    report_id: str, request: ResolveReportRequest, user: AuthenticatedUser = Depends(require_admin)
) -> None:
    await service.dismiss_report(user, report_id, request.notes)


@router.get("/audit-logs", response_model=list[AuditLogEntryWithActor])
async def list_audit_logs(
    target_entity: str | None = None,
    actor_id: str | None = None,
    action: AuditEventName | None = None,
    user: AuthenticatedUser = Depends(require_admin),
    page: Page = Depends(paginate),
) -> list[dict]:
    """The audit log, newest first, each row with its §51 label (BR-15). `action` filters by one event name."""
    return page.finish(await service.fetch_audit_logs(user, target_entity, actor_id, action))


@router.get("/audit-events", response_model=list[AuditEventNameEntry])
async def list_audit_events(user: AuthenticatedUser = Depends(require_admin)) -> list[dict]:
    """The SRDS §51 audit event names with their labels, for the audit screen's filter. Reference data, so no paging."""
    return await service.fetch_audit_event_names(user)


# Lists every order on the platform, optionally by status.
@router.get("/orders", response_model=list[OrderWithItems])
async def list_all_orders(
    user: AuthenticatedUser = Depends(require_admin),
    page: Page = Depends(paginate),
    status: OrderStatus | None = None,
    overdue: bool = False,
) -> list[dict]:
    return page.finish(await service.fetch_all_orders(user, status, overdue))


@router.get("/ai-activity", response_model=AiActivity)
async def get_ai_activity(user: AuthenticatedUser = Depends(require_admin)) -> dict:
    """Scans, failures, low-confidence results and expert referrals over the last 30 days (SRDS §37). Counts only."""
    return await service.fetch_ai_activity(user)


@router.get("/disease-knowledge", response_model=list[DiseaseKnowledgeEntry])
async def list_disease_knowledge(user: AuthenticatedUser = Depends(require_admin)) -> list[dict]:
    """The advisory text per model class, English and Urdu raw with a review state each (SRDS §37, D21). One row per
    class, so no paging. The edit form's source, so it never follows the request language."""
    return await service.fetch_disease_knowledge(user)


# Returns one disease knowledge entry.
@router.get("/disease-knowledge/{class_label}", response_model=DiseaseKnowledgeEntry)
async def get_disease_knowledge(class_label: str, user: AuthenticatedUser = Depends(require_admin)) -> dict:
    return await service.fetch_disease_knowledge_entry(user, class_label)


@router.patch("/disease-knowledge/{class_label}", response_model=DiseaseKnowledgeEntry)
async def update_disease_knowledge(
    class_label: str, request: DiseaseKnowledgeUpdate, user: AuthenticatedUser = Depends(require_admin)
) -> dict:
    """Edits the text in either language; an edited language that was reviewed goes back to pending review, the other
    keeps its review. Audited as AI Configuration Changed (BR-15)."""
    return await service.update_disease_knowledge(user, class_label, request.model_dump(exclude_unset=True))


@router.post("/disease-knowledge/{class_label}/review", response_model=DiseaseKnowledgeEntry)
async def review_disease_knowledge(class_label: str, user: AuthenticatedUser = Depends(require_admin)) -> dict:
    """Signs the English text off as reviewed by this admin. Audited as AI Configuration Changed (BR-15)."""
    return await service.review_disease_knowledge(user, class_label)


@router.post("/disease-knowledge/{class_label}/review-urdu", response_model=DiseaseKnowledgeEntry)
async def review_disease_knowledge_urdu(class_label: str, user: AuthenticatedUser = Depends(require_admin)) -> dict:
    """Signs the Urdu advice off, on its own (D21, BR-13); 409 while there is no Urdu advisory. Audited as AI
    Configuration Changed (BR-15)."""
    return await service.review_disease_knowledge_urdu(user, class_label)
