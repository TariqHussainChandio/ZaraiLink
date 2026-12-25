"""The simulated payment gateway: wallets (JazzCash, Easypaisa) and cards.

It decides an outcome from what the buyer enters, the way a gateway's test mode does, and moves no money (BR-11).
Nothing here is stored: the database keeps only the channel, the last four digits and the scenario (BR-14). A real
provider would replace this module behind the same two steps (`begin`, then the one-time code) and add a signed webhook.

Test inputs, the same on every run:
  * wallet number ending 01 is declined, ending 02 never answers (the payment stays processing until it is checked
    again); any other valid number succeeds;
  * card 4000 0000 0000 0002 is declined, 4000 0000 0000 9995 has insufficient funds; any other valid card succeeds;
  * the one-time code is OTP.
"""

import secrets
from dataclasses import dataclass
from datetime import date
from typing import Literal

import phonenumbers
from stdnum import luhn

Scenario = Literal["success", "declined", "insufficient_funds", "timeout"]

# The code the simulated gateway "sends"; the app shows it as a hint under the field.
OTP = "123456"

# How long a gateway that "has not answered" takes before a re-check settles the payment.
PENDING_SECONDS = 8

_WALLET_METHODS = ("jazzcash", "easypaisa")
_WALLET_SCENARIOS: dict[str, Scenario] = {"01": "declined", "02": "timeout"}
_CARD_SCENARIOS: dict[str, Scenario] = {"4000000000000002": "declined", "4000000000009995": "insufficient_funds"}


# The buyer entered something the gateway would refuse before sending a code.
class GatewayInputError(ValueError):
    pass


# What the gateway keeps after the first step: the channel, the last four digits and the outcome it will give.
@dataclass(frozen=True)
class Challenge:
    channel: str
    last4: str
    scenario: Scenario


# Reads a Pakistani mobile number ("0300 1234501", "+92 300 1234501") and returns it as 03XXXXXXXXX.
def _parse_wallet_number(raw: str) -> str:
    try:
        parsed = phonenumbers.parse(raw, "PK")
    except phonenumbers.NumberParseException as exc:
        raise GatewayInputError("Enter a valid mobile number, like 0300 1234567") from exc
    if not phonenumbers.is_valid_number(parsed) or (
        phonenumbers.number_type(parsed) != phonenumbers.PhoneNumberType.MOBILE
    ):
        raise GatewayInputError("Enter a valid mobile number, like 0300 1234567")
    return "0" + str(parsed.national_number)


def _wallet_challenge(method: str, mobile: str | None) -> Challenge:
    if not mobile:
        raise GatewayInputError("Enter the mobile number of your account")
    number = _parse_wallet_number(mobile)
    return Challenge(channel=method, last4=number[-4:], scenario=_WALLET_SCENARIOS.get(number[-2:], "success"))


# Checks the card the way a form does: number (Luhn), expiry not past, security code length.
def _card_challenge(number: str | None, expiry: str | None, cvc: str | None, today: date) -> Challenge:
    digits = "".join(ch for ch in (number or "") if ch.isdigit())
    if not 13 <= len(digits) <= 19 or not luhn.is_valid(digits):
        raise GatewayInputError("Enter a valid card number")
    try:
        month_text, year_text = (expiry or "").split("/")
        month, year = int(month_text), 2000 + int(year_text)
    except ValueError as exc:
        raise GatewayInputError("Enter the expiry as MM/YY") from exc
    if not 1 <= month <= 12 or (year, month) < (today.year, today.month):
        raise GatewayInputError("This card has expired")
    if not (cvc or "").isdigit() or len(cvc or "") not in (3, 4):
        raise GatewayInputError("Enter the 3 or 4 digit security code")
    return Challenge(channel="card", last4=digits[-4:], scenario=_CARD_SCENARIOS.get(digits, "success"))


def begin(
    method: str, *, mobile: str | None, card_number: str | None, expiry: str | None, cvc: str | None
) -> Challenge:
    """First step: validate what the buyer typed and decide the outcome. Raises GatewayInputError on a bad entry."""
    if method in _WALLET_METHODS:
        return _wallet_challenge(method, mobile)
    if method == "card":
        return _card_challenge(card_number, expiry, cvc, date.today())
    raise GatewayInputError("This payment method is not made through the payment gateway")


# A reference like a gateway's own: TXN and twelve digits.
def new_reference() -> str:
    return "TXN" + "".join(str(secrets.randbelow(10)) for _ in range(12))


# True for a code that is exactly the one the gateway sent.
def otp_matches(code: str) -> bool:
    return secrets.compare_digest(code.strip(), OTP)
