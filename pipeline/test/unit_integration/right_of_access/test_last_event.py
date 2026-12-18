from datetime import datetime, timezone

from pipeline.right_of_access import START_DATE
from pipeline.right_of_access.last_event import resolve_last_event

LATEST = datetime(2026, 12, 17, 9, 0, tzinfo=timezone.utc)


def test_forced_iso_date_is_not_day_first():
    forced = resolve_last_event("2026-03-04", LATEST)
    assert (forced.year, forced.month, forced.day) == (2026, 3, 4)
    assert forced.utcoffset() is not None


def test_forced_datetime_with_offset():
    assert resolve_last_event("2026-03-04T09:30:00+00:00", LATEST) == datetime(
        2026, 3, 4, 9, 30, tzinfo=timezone.utc
    )


def test_latest_indexed_used_when_not_forced():
    assert resolve_last_event(None, LATEST) == LATEST


def test_fallback_when_nothing_indexed():
    assert resolve_last_event(None, None) == START_DATE
