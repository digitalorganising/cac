from pipeline.right_of_access.events import events_from_outcome
from pipeline.right_of_access.types import RightOfAccessOutcome

URL = "https://www.gov.uk/government/publications/cac-outcome-unison-example"


def outcome(extracted_data):
    return RightOfAccessOutcome.model_validate(
        {
            "id": "FTA/01/2026",
            "last_updated": "2026-11-24T07:01:30+00:00",
            "outcome_url": URL,
            "outcome_title": "UNISON & Example Care Ltd",
            "documents": {"application_received": "received on 23 November 2026"},
            "document_urls": {"application_received": URL + "/application-progress"},
            "extracted_data": extracted_data,
        }
    )


def test_events_application_received():
    events = events_from_outcome(
        outcome({"application_received": {"decision_date": "2026-11-23"}})
    )
    assert [e.model_dump(by_alias=True, mode="json") for e in events] == [
        {
            "type": {"value": "application_received", "label": "Application received"},
            "date": "2026-11-23",
            "description": None,
            "sourceDocumentUrl": URL + "/application-progress",
        }
    ]


def test_events_without_date():
    assert events_from_outcome(outcome({"application_received": None})) == []
