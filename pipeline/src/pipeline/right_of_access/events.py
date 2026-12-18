from datetime import date
from typing import Optional

from pydantic import BaseModel, Field, HttpUrl, field_serializer

from ..transforms.labelled_enum import LabelledEnum
from .documents import RightOfAccessDocumentType
from .types import RightOfAccessOutcome


class RightOfAccessEventType(LabelledEnum):
    ApplicationReceived = "application_received", "Application received"


class RightOfAccessEvent(BaseModel):
    type: RightOfAccessEventType
    date: date
    description: Optional[str] = None
    source_document_url: Optional[HttpUrl] = Field(
        default=None, serialization_alias="sourceDocumentUrl"
    )

    @field_serializer("date")
    def serialize_date(self, date: date, _info):
        return date.isoformat()

    @field_serializer("type")
    def serialize_event_type(self, type: RightOfAccessEventType, _info):
        return {"value": type.value, "label": type.label}


def events_from_outcome(outcome: RightOfAccessOutcome) -> list[RightOfAccessEvent]:
    events = []
    received = outcome.extracted_data.get(
        RightOfAccessDocumentType.application_received
    )
    if received is not None:
        events.append(
            RightOfAccessEvent(
                type=RightOfAccessEventType.ApplicationReceived,
                date=date.fromisoformat(received.decision_date),
                source_document_url=outcome.document_urls.get(
                    RightOfAccessDocumentType.application_received
                ),
            )
        )
    return sorted(events, key=lambda e: e.date)
