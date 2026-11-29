"""UTC timestamp helpers shared by models and application services."""

from datetime import datetime, timezone


def utc_now() -> datetime:
    """Return an aware UTC timestamp for timezone-aware database columns."""
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    """Treat legacy naive timestamps as UTC and normalize aware values."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)
