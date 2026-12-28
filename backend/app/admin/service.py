"""Admin business logic: stats, users, reports, audit log, AI activity and disease knowledge."""

import asyncio
from datetime import UTC, datetime, time, timedelta

from app.admin import repository as repo
from app.auth.dependencies import AuthenticatedUser, forget_profile
from app.common import account_status
from app.common.errors import AppHTTPException
from app.common.language import Language
from app.common.notifications import service as notifications
from app.common.orders import service as orders_service
from app.dealer import service as dealer_service


# Counts users by role, listings and orders for the dashboard.
async def fetch_platform_stats(user: AuthenticatedUser) -> dict:
    roles, total_listings, total_orders = await asyncio.gather(
        repo.fetch_role_counts(user.access_token),
        repo.count_listings(user.access_token),
        repo.count_orders(user.access_token),
    )
    users_by_role: dict[str, int] = {}
    for row in roles:
        users_by_role[row["role"]] = users_by_role.get(row["role"], 0) + 1

    return {
        "total_users": len(roles),
        "users_by_role": users_by_role,
        "total_listings": total_listings,
        "total_orders": total_orders,
    }


# Lists user profiles, optionally filtered.
async def fetch_all_profiles(
    user: AuthenticatedUser, role: str | None = None, account_status: str | None = None
) -> list[dict]:
    return await repo.fetch_all_profiles(user.access_token, role, account_status)


# Suspends or reactivates a user; the admin cannot suspend themselves.
async def set_profile_suspended(user: AuthenticatedUser, profile_id: str, is_suspended: bool) -> None:
    # D19: nobody suspends the one admin; the admin suspending themselves would lock the platform.
    if profile_id == user.id:
        raise AppHTTPException(409, "The admin account cannot be suspended", "conflict")
    await repo.set_profile_suspended(user.access_token, profile_id, is_suspended)
    forget_profile(profile_id)
    # The audit row is written atomically by the database (20261023080000).


# Changes a user's role; the admin's own role cannot change.
async def update_user_role(user: AuthenticatedUser, profile_id: str, new_role: str) -> None:
    # D19: the admin's own role is fixed (the schema already keeps "admin" out of new_role); guard_profiles_role refuses
    # both again in the database.
    role = await repo.fetch_profile_role(user.access_token, profile_id)
    if role is None:
        raise AppHTTPException(404, "No such account", "not_found")
    if role == "admin":
        raise AppHTTPException(409, "The admin account's role is fixed", "conflict")
    await repo.update_profile_role(user.access_token, profile_id, new_role)
    forget_profile(profile_id)
    # The audit row is written atomically by the database (20261023080000).


async def decide_dealer_application(
    user: AuthenticatedUser, profile_id: str, decision: account_status.Decision, reason: str | None
) -> dict:
    """A dealer's application from User Management. Experts are decided from their verification route, which shows
    their application; this route refuses them so each role has one place where it is reviewed."""
    role = await repo.fetch_profile_role(user.access_token, profile_id)
    if role is None:
        raise AppHTTPException(404, "No such account", "not_found")
    if role != "dealer":
        raise AppHTTPException(409, "Only a dealer is decided here; experts are reviewed in Approvals", "conflict")
    result = await account_status.decide(user, profile_id, decision, reason)
    # After the commit: the email reports a decision that has happened (SRDS §8, §9), and the admin is told whether
    # it went out.
    result["email_delivered"] = await notifications.send_application_decision(user, profile_id, role, decision, reason)
    return result


# Lists abuse reports.
async def fetch_reports(user: AuthenticatedUser, status: str | None) -> list[dict]:
    return await repo.fetch_reports(user.access_token, status)


# Marks a report resolved by this admin.
async def resolve_report(user: AuthenticatedUser, report_id: str, notes: str | None) -> None:
    await repo.resolve_report(user.access_token, report_id, "resolved", user.id, notes)
    # The audit row is written atomically by the database (20261023080000).


# Marks a report dismissed by this admin.
async def dismiss_report(user: AuthenticatedUser, report_id: str, notes: str | None) -> None:
    await repo.resolve_report(user.access_token, report_id, "dismissed", user.id, notes)
    # The audit row is written atomically by the database (20261023080000).


# Lists audit-log rows with a readable label for each action.
async def fetch_audit_logs(
    user: AuthenticatedUser, target_entity: str | None, actor_id: str | None, action: str | None
) -> list[dict]:
    # The label comes from the one vocabulary table (SRDS §51), read once per request, so the audit screen shows the
    # same words as the database. The foreign key guarantees every action has a row; the name itself is the fallback
    # only if a row were hidden from the caller.
    logs, names = await asyncio.gather(
        repo.fetch_audit_logs(user.access_token, target_entity, actor_id, action),
        repo.fetch_audit_event_names(user.access_token),
    )
    labels = {row["name"]: row["label"] for row in names}
    return [{**log, "action_label": labels.get(log["action"], log["action"])} for log in logs]


# Returns the audit event names and labels.
async def fetch_audit_event_names(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_audit_event_names(user.access_token)


async def fetch_queue_counts(user: AuthenticatedUser) -> dict:
    """The dashboard's moderation queues (SRDS §14), counted by admin_queue_counts() in one call. The function checks
    is_admin() itself, and runs with the admin's own token, so no count leaks to anyone else."""
    return await repo.fetch_queue_counts(user.access_token)


# Lists every order, through the orders module.
async def fetch_all_orders(user: AuthenticatedUser, status: str | None = None, overdue: bool = False) -> list[dict]:
    return await orders_service.fetch_all_orders(user, status, overdue)


# --- dealer applications (A3b; SRDS §8, §12). The dealer's tables belong to the dealer module, reached through its
# service; the decision stays on decide_dealer_application() above.


# Lists dealer applications, through the dealer module, with the reference names (crops) in the admin's language (D21).
# A display read only: no admin edit form is filled from it.
async def fetch_dealer_applications(user: AuthenticatedUser, status: str, language: Language = "en") -> list[dict]:
    return await dealer_service.fetch_applications_for_admin(user, status, language)


# Returns one dealer application, through the dealer module, in the admin's language (D21).
async def fetch_dealer_application(user: AuthenticatedUser, dealer_id: str, language: Language = "en") -> dict:
    return await dealer_service.fetch_application_for_admin(user, dealer_id, language)


# Returns a short-lived signed link to one dealer document.
async def dealer_document_url(user: AuthenticatedUser, dealer_id: str, document_id: str) -> str:
    return await dealer_service.document_url_for_admin(user, dealer_id, document_id)


# --- required documents (A3b; SRDS §7)


# Lists every required-document entry.
async def fetch_required_documents(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_required_documents(user.access_token)


# Creates a required-document entry.
async def create_required_document(user: AuthenticatedUser, fields: dict) -> dict:
    return await repo.create_required_document(user.access_token, fields)


# Updates a required-document entry; an empty change is refused.
async def update_required_document(user: AuthenticatedUser, document_id: str, fields: dict) -> dict:
    if not fields:
        raise AppHTTPException(422, "Nothing to change", "validation_failed")
    return await repo.update_required_document(user.access_token, document_id, fields)


# --- AI activity (A6; SRDS §37). Simple on purpose: the rows of the window are fetched and counted here, so the
# numbers need no view or function of their own and every read stays under the admin's row-level security.

AI_ACTIVITY_WINDOW_DAYS = 30
# The same line the AI report draws: below it the farmer is told the result is uncertain and to ask an expert (BR-13).
LOW_CONFIDENCE_THRESHOLD = 0.60


# The highest confidence score of a scan, or None if it has none.
def _best_confidence(case: dict) -> float | None:
    scores = [float(p["confidence_score"]) for p in case.get("disease_predictions") or []]
    return max(scores) if scores else None


# Counts scans, failures, low-confidence results and referrals per day.
async def fetch_ai_activity(user: AuthenticatedUser) -> dict:
    today = datetime.now(UTC).date()
    first_day = today - timedelta(days=AI_ACTIVITY_WINDOW_DAYS - 1)
    since = datetime.combine(first_day, time.min, tzinfo=UTC).isoformat()
    cases, referrals = await asyncio.gather(
        repo.fetch_disease_cases_since(user.access_token, since),
        repo.fetch_ai_referrals_since(user.access_token, since),
    )

    days = {
        (first_day + timedelta(days=offset)).isoformat(): {"scans": 0, "failed": 0, "low_confidence": 0, "referrals": 0}
        for offset in range(AI_ACTIVITY_WINDOW_DAYS)
    }
    failed = predicted = low_confidence = 0
    for case in cases:
        day = days.get(_utc_day(case["created_at"]))
        if day is None:
            continue
        day["scans"] += 1
        if case.get("status") == "failed":
            failed += 1
            day["failed"] += 1
            continue
        confidence = _best_confidence(case)
        if case.get("status") == "predicted" or confidence is not None:
            predicted += 1
            if confidence is not None and confidence < LOW_CONFIDENCE_THRESHOLD:
                low_confidence += 1
                day["low_confidence"] += 1
    referral_count = 0
    for consultation in referrals:
        day = days.get(_utc_day(consultation["created_at"]))
        if day is not None:
            referral_count += 1
            day["referrals"] += 1

    scans = sum(day["scans"] for day in days.values())
    return {
        "window_days": AI_ACTIVITY_WINDOW_DAYS,
        "since": since,
        "scans": scans,
        "failed": failed,
        "predicted": predicted,
        "low_confidence": low_confidence,
        "low_confidence_share": round(low_confidence / predicted, 4) if predicted else 0.0,
        "referrals": referral_count,
        "days": [{"date": date, **counts} for date, counts in days.items()],
    }


# The UTC date (YYYY-MM-DD) of a timestamp.
def _utc_day(timestamp: str) -> str:
    return datetime.fromisoformat(timestamp).astimezone(UTC).date().isoformat()


# --- disease knowledge base (A6; SRDS §37). The advisory text the AI report shows. The table's policies admit only the
# admin for a write; the routes demand the role too so the refusal is a clear 403 before any query. Every write is
# audited as "AI Configuration Changed" (SRDS §51, BR-15) by the table's trigger, not here (see below).


# Lists every disease knowledge entry.
async def fetch_disease_knowledge(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_disease_knowledge(user.access_token)


# Returns one disease knowledge entry, or a 404.
async def fetch_disease_knowledge_entry(user: AuthenticatedUser, class_label: str) -> dict:
    entry = await repo.fetch_disease_knowledge_entry(user.access_token, class_label)
    if entry is None:
        raise AppHTTPException(404, "No such disease class", "not_found")
    return entry


# The text each review signs off (D21): an English edit re-opens only the English review, an Urdu edit only the Urdu
# one, as the two database guards do (guard_disease_knowledge_review, guard_disease_knowledge_urdu_review).
ENGLISH_TEXT_FIELDS = frozenset({"crop", "disease", "symptoms", "treatment", "precautions", "advisory"})
URDU_TEXT_FIELDS = frozenset({"crop_ur", "disease_ur", "symptoms_ur", "treatment_ur", "precautions_ur", "advisory_ur"})


# The fields of `names` whose new value differs from the stored one.
def _changed(fields: dict, previous: dict, names: frozenset[str]) -> bool:
    return any(name in fields and fields[name] != previous.get(name) for name in names)


# Saves an edit; reviewed text that changes goes back to pending review, per language.
async def update_disease_knowledge(user: AuthenticatedUser, class_label: str, fields: dict) -> dict:
    if not fields:
        raise AppHTTPException(422, "Nothing to change", "validation_failed")
    previous = await fetch_disease_knowledge_entry(user, class_label)
    changes = dict(fields)
    # Reviewed text that is edited is no longer the text that was reviewed: it goes back to the queue, and the report
    # shows it as unreviewed until an admin signs it off again. The edit form sends both languages on every save, so
    # a field counts as edited only when its value differs: saving the Urdu must not re-open the English review.
    if previous["review_status"] == "reviewed" and _changed(fields, previous, ENGLISH_TEXT_FIELDS):
        changes.update({"review_status": "pending_review", "reviewed_by": None, "reviewed_at": None})
    if previous.get("review_status_ur") == "reviewed" and _changed(fields, previous, URDU_TEXT_FIELDS):
        changes["review_status_ur"] = "pending_review"
    # The audit row is written atomically by the database trigger audit_disease_knowledge (20261022080000).
    return await repo.update_disease_knowledge(user.access_token, class_label, changes)


# Marks an entry as reviewed by this admin, with the time.
async def review_disease_knowledge(user: AuthenticatedUser, class_label: str) -> dict:
    await fetch_disease_knowledge_entry(user, class_label)  # a missing class is a 404 before any write
    # The audit row is written atomically by the database trigger audit_disease_knowledge (20261022080000).
    return await repo.update_disease_knowledge(
        user.access_token,
        class_label,
        {"review_status": "reviewed", "reviewed_by": user.id, "reviewed_at": datetime.now(UTC).isoformat()},
    )


async def review_disease_knowledge_urdu(user: AuthenticatedUser, class_label: str) -> dict:
    """Signs off the Urdu advice of an entry (D21, BR-13), separately from the English: until then the farmer's Urdu
    report says the advice has not been reviewed. There is no Urdu advice to review while `advisory_ur` is empty, which
    the table's check disease_knowledge_urdu_reviewed_has_text also refuses; saying so first gives the admin a clear
    409 instead of a database error. The table has no Urdu reviewer columns: who reviewed and when is the audit row."""
    entry = await fetch_disease_knowledge_entry(user, class_label)  # a missing class is a 404 before any write
    if not (entry.get("advisory_ur") or "").strip():
        raise AppHTTPException(409, "There is no Urdu advice to review yet. Write the Urdu advisory first.", "conflict")
    # The audit row ("AI Configuration Changed", review_status_ur pending_review -> reviewed, the admin as actor) is
    # written atomically by the database trigger audit_disease_knowledge (20261022080000).
    return await repo.review_disease_knowledge_urdu(user.access_token, class_label)
