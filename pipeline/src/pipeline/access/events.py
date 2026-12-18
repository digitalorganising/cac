from datetime import date
from typing import Optional

from pydantic import BaseModel, Field, HttpUrl, field_serializer

from ..transforms.labelled_enum import LabelledEnum
from .documents import AccessDocumentType
from .types import AccessOutcome


class AccessEventType(LabelledEnum):
    ApplicationReceived = "application_received", "Application received"


class AccessEvent(BaseModel):
    type: AccessEventType
    date: date
    description: Optional[str] = None
    source_document_url: Optional[HttpUrl] = Field(
        default=None, serialization_alias="sourceDocumentUrl"
    )

    @field_serializer("date")
    def serialize_date(self, date: date, _info):
        return date.isoformat()

    @field_serializer("type")
    def serialize_event_type(self, type: AccessEventType, _info):
        return {"value": type.value, "label": type.label}


def events_from_outcome(outcome: AccessOutcome) -> list[AccessEvent]:
    events = []
    received = outcome.extracted_data.get(AccessDocumentType.application_received)
    if received is not None:
        events.append(
            AccessEvent(
                type=AccessEventType.ApplicationReceived,
                date=date.fromisoformat(received.decision_date),
                source_document_url=outcome.document_urls.get(
                    AccessDocumentType.application_received
                ),
            )
        )
    return sorted(events, key=lambda e: e.date)
