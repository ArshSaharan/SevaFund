"""The time, as the database keeps it."""
import datetime


def utcnow() -> datetime.datetime:
    """Now in UTC, without a time zone: every date in the database is stored that way, and the two kinds can't be compared.
    Python's own utcnow() did the same and is on its way out."""
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
