"""Right of Access cases (from 2026): a separate case type from recognition outcomes.

Not to be confused with `DocumentType.access_decision_or_dispute`, which is about
access during a recognition ballot.
"""

from datetime import datetime

from dateutil.tz import gettz

FIRST_YEAR = 2026
START_DATE = datetime(FIRST_YEAR, 1, 1, tzinfo=gettz("Europe/London"))

RAW_NAMESPACE = "right-of-access-raw"
INDEXED_NAMESPACE = "right-of-access-indexed"


def index_name(namespace: str, suffix: str | None) -> str:
    return f"{namespace}-{suffix}" if suffix else namespace
