"""Profile routes: update the profile, delete the account, and the dealer/expert application."""

from fastapi import APIRouter, Depends

from app.auth.dependencies import (
    AuthenticatedUser,
    get_current_user_any_status,
    require_authenticated_user,
)
from app.common.language import Language, get_language
from app.common.profile import service
from app.common.profile.schemas import Address, AddressInput, DeleteAccountRequest, ProfileUpdateRequest
from app.common.schemas import RequiredDocument

router = APIRouter(prefix="/api/v1/profile", tags=["profile"])


# Updates the signed-in user's own profile fields.
@router.patch("", status_code=204)
async def update_profile(
    request: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user_any_status),
) -> None:
    # exclude_unset so an omitted field is left alone rather than overwritten to NULL — matches
    # the frontend's existing partial-update semantics (ProfileUpdateInput's all-optional fields).
    await service.update_profile(user, request.model_dump(exclude_unset=True))


# Deletes the caller's own account after checking their password.
@router.delete("/me", status_code=204)
async def delete_own_account(
    request: DeleteAccountRequest,
    user: AuthenticatedUser = Depends(get_current_user_any_status),
) -> None:
    await service.delete_own_account(user, request.password)


@router.get("/application/required-documents", response_model=list[RequiredDocument])
async def list_required_documents(
    user: AuthenticatedUser = Depends(get_current_user_any_status),
    language: Language = Depends(get_language),
) -> list[dict]:
    """The documents the caller's role is asked for (SRDS §7, §10), as an admin last set them; empty for a role
    that does not apply. The label and description are in the request's language (D21)."""
    return await service.fetch_required_documents(user, language)


@router.post("/application/submit", status_code=204)
async def submit_application(user: AuthenticatedUser = Depends(get_current_user_any_status)) -> None:
    """A dealer or expert sends their application for review, the first time or after a rejection (SRDS §8, §11;
    D10). The database checks it is complete first (submit_application()); `application_incomplete` names what is
    missing. Open to a pending or rejected account by design: it is how one becomes approved."""
    await service.submit_application(user)


# The caller's saved delivery addresses.
@router.get("/addresses", response_model=list[Address])
async def list_addresses(user: AuthenticatedUser = Depends(require_authenticated_user)) -> list[dict]:
    return await service.fetch_addresses(user)


@router.post("/addresses", response_model=Address)
async def create_address(request: AddressInput, user: AuthenticatedUser = Depends(require_authenticated_user)) -> dict:
    return await service.create_address(user, request.model_dump())


@router.put("/addresses/{address_id}", response_model=Address)
async def update_address(
    address_id: str, request: AddressInput, user: AuthenticatedUser = Depends(require_authenticated_user)
) -> dict:
    return await service.update_address(user, address_id, request.model_dump())


@router.delete("/addresses/{address_id}", status_code=204)
async def delete_address(address_id: str, user: AuthenticatedUser = Depends(require_authenticated_user)) -> None:
    await service.delete_address(user, address_id)
