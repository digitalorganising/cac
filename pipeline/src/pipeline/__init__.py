from dateutil.parser import parse as date_parse
from dateutil.utils import default_tzinfo
from dateutil.tz import gettz


def london_date(date_str: str, **parse_kwargs):
    london_tz = gettz("Europe/London")
    parse_kwargs.setdefault("dayfirst", True)
    return default_tzinfo(date_parse(date_str, **parse_kwargs), london_tz)


def london_iso_date(date_str: str):
    """Like london_date, for ISO 8601 strings (which day-first parsing misreads)."""
    return london_date(date_str, dayfirst=False)
