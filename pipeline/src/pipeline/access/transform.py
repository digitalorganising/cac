from ..transforms import flatten_facets, get_parties
from .documents import AccessDocumentType
from .events import AccessEventType, events_from_outcome
from .types import AccessOutcome


def _event_date(events: list[dict], event_type: AccessEventType) -> str | None:
    return next(
        (e["date"] for e in events if e["type"]["value"] == event_type.value), None
    )


def transform_for_index(outcome: AccessOutcome) -> dict:
    """Build the access-indexed document for one access outcome."""
    parties = get_parties(outcome.outcome_title)
    events = [
        e.model_dump(by_alias=True, mode="json") for e in events_from_outcome(outcome)
    ]
    key_dates = {
        "applicationReceived": _event_date(events, AccessEventType.ApplicationReceived)
    }
    documents = {AccessDocumentType(k).value: v for k, v in outcome.documents.items()}

    return {
        "id": outcome.id,
        "documents": documents,
        "display": {
            "title": outcome.outcome_title,
            "reference": outcome.id,
            "cacUrl": outcome.outcome_url,
            "lastUpdated": outcome.last_updated,
            "parties": parties,
            "events": events,
            "keyDates": key_dates,
        },
        "filter": {
            "lastUpdated": outcome.last_updated,
            "reference": outcome.id,
            "parties.unions": parties["unions"],
            "parties.employer": parties["employer"],
            "keyDates.applicationReceived": key_dates["applicationReceived"],
            "events.type": [e["type"]["value"] for e in events],
            "events.date": [e["date"] for e in events],
        },
        "facet": flatten_facets(
            {
                "parties.unions": parties["unions"],
                "events.type": [e["type"] for e in events],
            }
        ),
    }
