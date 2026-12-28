"""Request bodies for the profile routes."""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.common.language import Language
from app.common.phone import e164_phone


class DeleteAccountRequest(BaseModel):
    # Re-authentication — the current password, not the access token, proves the
    # caller really intends this. No new-value fields: this endpoint only ever deletes the
    # caller's own account, derived from their verified session, never a request-supplied id.
    password: str


# Fields a user may change on their own profile; all optional.
class ProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    location: str | None = None
    avatar_url: str | None = None
    country: str | None = None
    province: str | None = None
    city: str | None = None
    village: str | None = None
    street: str | None = None
    notifications_enabled: bool | None = None
    # What a seller charges to deliver an order (D23). Like preferred_language: never written when omitted.
    delivery_charge: float = Field(default=0, ge=0, le=100_000)
    # D21: the language the person chose in the app, which their emails follow. Not nullable, so an explicit null is a
    # 422 rather than a write the NOT NULL column refuses; the default only applies to the schema, because the router
    # dumps with exclude_unset and an omitted field is never written.
    preferred_language: Language = "en"


def _text(max_length: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)


class AddressInput(BaseModel):
    """A saved delivery address. Its copy on an order is taken at checkout, so editing one changes no order."""

    label: Annotated[str, _text(40)]
    address: Annotated[str, _text(300)]
    city: Annotated[str, _text(80)]
    phone: Annotated[str, Field(max_length=30), AfterValidator(e164_phone)]
    is_default: bool = False


class Address(BaseModel):
    id: str
    label: str
    address: str
    city: str
    phone: str
    is_default: bool
