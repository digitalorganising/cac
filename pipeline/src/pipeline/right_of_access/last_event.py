from datetime import datetime

from opensearchpy import AsyncOpenSearch, NotFoundError

from .. import london_date
from . import START_DATE


async def latest_indexed_update(client: AsyncOpenSearch, index: str) -> datetime | None:
    """Newest `filter.lastUpdated` in an indexed Right of Access index, if any."""
    try:
        response = await client.search(
            index=index,
            body={
                "size": 0,
                "aggs": {"latest": {"max": {"field": "filter.lastUpdated"}}},
            },
        )
    except NotFoundError:
        return None
    latest = response["aggregations"]["latest"]
    if latest.get("value") is None:
        return None
    return datetime.fromisoformat(latest["value_as_string"])


def resolve_last_event(forced: str | None, latest_indexed: datetime | None) -> datetime:
    """Forced date (ISO, London if no offset), else newest indexed update, else the fallback."""
    if forced:
        # Not london_date: it parses day-first, which misreads ISO dates
        return london_date(forced, dayfirst=False)
    return latest_indexed or START_DATE
