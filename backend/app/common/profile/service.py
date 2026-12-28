"""Profile business logic: profile updates, account deletion and application submit."""

from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.auth.dependencies import AuthenticatedUser, forget_profile
from app.common.errors import AppHTTPException
from app.common.language import Language, pick, pick_optional
from app.common.profile import repository as repo

# D19: the admin's details are set by the system (docs/process/admin-bootstrap-runbook.md). The admin changes the
# password (an Auth call from the app), preferences and, since D20, their photo; guard_profiles_role refuses the same
# fields again (20261122090000_admin_profile_photo.sql).
ADMIN_FIXED_FIELDS = frozenset({"full_name", "phone", "location", "country", "province", "city", "village", "street"})


async def fetch_addresses(user: AuthenticatedUser) -> list[dict]:
    return await repo.fetch_addresses(user.access_token)


# The database allows ten per account and refuses the eleventh.
async def create_address(user: AuthenticatedUser, fields: dict) -> dict:
    try:
        return await repo.insert_address(user.access_token, user.id, fields)
    except APIError as exc:
        if exc.code == "23514":
            raise AppHTTPException(409, "You can keep up to 10 addresses. Delete one first.", "conflict") from exc
        raise


async def update_address(user: AuthenticatedUser, address_id: str, fields: dict) -> dict:
    return await repo.update_address(user.access_token, address_id, fields)


async def delete_address(user: AuthenticatedUser, address_id: str) -> None:
    await repo.delete_address(user.access_token, address_id)


# Updates the caller's profile; the admin cannot change the fields the system sets.
async def update_profile(user: AuthenticatedUser, patch: dict) -> None:
    if user.role == "admin" and ADMIN_FIXED_FIELDS & patch.keys():
        raise AppHTTPException(403, "The admin account's details are set by the system.", "forbidden")
    # `role`/`is_suspended` are simply not fields on ProfileUpdateRequest (common/profile/schemas.py) —
    # a self-service profile update has no way to even attempt setting them, on top of
    # `guard_profiles_role`'s own trigger-level block for `role` specifically.
    await repo.update_profile(user.access_token, user.id, patch)


async def delete_own_account(user: AuthenticatedUser, password: str) -> None:
    """Deletes the caller's account. Order matters and is deliberate:

    1. Re-authenticate (password confirm) — a stolen, still-valid access token alone is not
       enough to permanently delete an account.
    2. Anonymize the profile row in place (kept, never deleted, so every existing embed on this
       user's historical orders/reviews/messages still resolves).
    3. Delete owned storage objects (avatars, disease-images, expert-documents — see
       profile_repository's own note on the buckets NOT covered by this sweep).
    4. Audit-log the action, before the account that would otherwise be the log's own subject
       stops being able to authenticate.
    5. Soft-delete the auth user last — `should_soft_delete=True` blocks future sign-in without
       physically removing the `auth.users` row, so the `on delete cascade` down to `profiles`
       (and everything cascading from that) never fires. A plain delete here would silently
       destroy everything step 2 just anonymized.

    No email/phone on the account (phone sign-up is still Blocked project-wide) means there is
    no channel to re-authenticate through yet — rejected explicitly rather than silently skipping
    the check.
    """
    if user.role == "admin":
        # D19: the platform's one admin; deleting it would leave nobody to run the platform.
        raise AppHTTPException(403, "The admin account cannot be deleted.", "forbidden")
    if not user.email:
        raise HTTPException(status_code=422, detail="Account deletion needs an email to confirm your password.")
    if not await repo.reauthenticate(user.email, password):
        raise AppHTTPException(401, "Incorrect password.", "incorrect_password")

    await repo.anonymize_profile(user.access_token, user.id)
    await repo.delete_owned_storage_objects(user.id)
    await repo.log_self_deletion(user.id)
    await repo.soft_delete_auth_user(user.id)


# Returns the documents a dealer or expert must upload; empty for other roles. D21: the Urdu label and description
# replace the English in the same fields when the request is in Urdu and the admin has written them; a missing Urdu
# text falls back to English, so the shape of the response never changes.
async def fetch_required_documents(user: AuthenticatedUser, language: Language = "en") -> list[dict]:
    if user.role not in ("dealer", "expert"):
        return []
    rows = await repo.fetch_required_documents(user.access_token, user.role)
    return [
        {
            **row,
            "label": pick(row["label"], row.get("label_ur"), language),
            "description": pick_optional(row.get("description"), row.get("description_ur"), language),
        }
        for row in rows
    ]


# Sends the caller's application for review and clears the cached profile.
async def submit_application(user: AuthenticatedUser) -> None:
    await repo.submit_application(user.access_token)
    forget_profile(user.id)
