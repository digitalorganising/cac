import pytest
from pydantic import ValidationError

from pipeline.right_of_access.documents import RightOfAccessDocumentType
from pipeline.right_of_access.types import (
    RightOfAccessDecisionRaw,
    right_of_access_decision_raw_mapping,
)

RAW = {
    "id": "FTA/01/2026:application_received",
    "reference": "FTA/01/2026",
    "outcome_url": "https://example.com/o",
    "outcome_title": "Union & Employer",
    "document_type": "application_received",
    "last_updated": "2026-11-24T07:01:30+00:00",
    "document_content": "This application was received on 23 November 2026",
    "document_url": "https://example.com/o/application-progress",
}


def test_raw_round_trip():
    model = RightOfAccessDecisionRaw.model_validate(RAW)
    assert model.document_type is RightOfAccessDocumentType.application_received
    dumped = model.model_dump(by_alias=True, mode="json")
    assert RightOfAccessDecisionRaw.model_validate(dumped) == model


def test_raw_rejects_recognition_type():
    with pytest.raises(ValidationError):
        RightOfAccessDecisionRaw.model_validate(
            {**RAW, "document_type": "acceptance_decision"}
        )


def test_mapping_covers_model_fields():
    assert set(right_of_access_decision_raw_mapping) == set(
        RightOfAccessDecisionRaw.model_fields
    )
