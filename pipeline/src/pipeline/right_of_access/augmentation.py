import re
from datetime import datetime

from ..types.decisions import DateOnly
from .documents import RightOfAccessDocumentType

# A complete written date, e.g. "23 November 2026", "1st Feb 2026"
_DATE = r"(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})"
RECEIVED_ON = re.compile(r"received on\s+" + _DATE, re.IGNORECASE)
ANY_DATE = re.compile(r"\b" + _DATE)


def _to_iso(match: re.Match) -> str | None:
    day, month, year = match.groups()
    for month_format in ("%B", "%b"):
        try:
            parsed = datetime.strptime(f"{day} {month} {year}", f"%d {month_format} %Y")
        except ValueError:
            continue
        return parsed.strftime("%Y-%m-%d")
    return None


def extract_received_date(content: str | None) -> str | None:
    """Date an application was received, as YYYY-MM-DD, or None.

    Looks for "received on <date>" first, because the Application Progress page
    may gain other dates (decisions) as a case goes on, then for the first
    complete date anywhere. Never guesses: fuzzy parsing (extract_date) invents
    dates from references like FTA/01/2026.
    """
    if not content:
        return None
    received = RECEIVED_ON.search(content)
    if received:
        return _to_iso(received)
    for match in ANY_DATE.finditer(content):
        date = _to_iso(match)
        if date:
            return date
    return None


def get_extracted_data(
    document_type: RightOfAccessDocumentType, content: str | None
) -> DateOnly | None:
    match document_type:
        case RightOfAccessDocumentType.application_received:
            date = extract_received_date(content)
            return DateOnly(decision_date=date) if date else None
