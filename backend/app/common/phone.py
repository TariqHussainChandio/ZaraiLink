"""The one rule for a phone number a person can be rung on."""

import phonenumbers


def e164_phone(value: str) -> str:
    """The number in E.164. A landline is fine; Pakistan is assumed without a code."""
    try:
        parsed = phonenumbers.parse(value, "PK")
    except phonenumbers.NumberParseException as exc:
        raise ValueError("Enter a valid phone number, like 0300 1234567") from exc
    if not phonenumbers.is_valid_number(parsed):
        raise ValueError("Enter a valid phone number, like 0300 1234567")
    return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
