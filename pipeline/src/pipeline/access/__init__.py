"""Access outcomes ("Right of Access" on GOV.UK, from 2026): the second kind of outcome, alongside recognition outcomes.

Not to be confused with `DocumentType.access_decision_or_dispute`, which is about
access during a recognition ballot.
"""

from datetime import datetime

from dateutil.tz import gettz

FIRST_YEAR = 2026
START_DATE = datetime(FIRST_YEAR, 1, 1, tzinfo=gettz("Europe/London"))

RAW_NAMESPACE = "access-raw"
INDEXED_NAMESPACE = "access-indexed"


def index_name(namespace: str, suffix: str | None) -> str:
    return f"{namespace}-{suffix}" if suffix else namespace
