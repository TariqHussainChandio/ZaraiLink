"""The calendar of the inventory (D30, W2): a report's day is the dealer's day, in Pakistan.

Days used to be UTC days, so a sale made at 2 am was reported on the day before. Pakistan keeps one time all year
(UTC+05:00, no daylight saving), so a fixed offset is exact and needs no time zone database on the server.
"""

from datetime import date, datetime, time, timedelta, timezone

PAKISTAN = timezone(timedelta(hours=5), "PKT")


def today() -> date:
    return datetime.now(PAKISTAN).date()


def day_start(day: date) -> str:
    """The first moment of a day, as the timestamp the ledger is filtered by."""
    return datetime.combine(day, time.min, tzinfo=PAKISTAN).isoformat()


def day_of(timestamp: str) -> date:
    """The day a ledger timestamp falls on."""
    return datetime.fromisoformat(timestamp).astimezone(PAKISTAN).date()
