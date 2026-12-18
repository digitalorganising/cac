from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel

from ..types.decisions import DateOnly
from .documents import RightOfAccessDocumentType


class RightOfAccessDecisionRaw(BaseModel):
    id: str
    reference: str
    outcome_url: str
    outcome_title: str
    document_type: RightOfAccessDocumentType
    last_updated: Optional[datetime] = None
    document_content: Optional[str] = None
    document_url: Optional[str] = None


right_of_access_decision_raw_mapping = {
    "id": {"type": "keyword"},
    "reference": {"type": "keyword"},
    "last_updated": {"type": "date"},
    "outcome_url": {"type": "keyword"},
    "outcome_title": {"type": "text"},
    "document_type": {"type": "keyword"},
    "document_content": {"type": "text"},
    "document_url": {"type": "keyword"},
}


class RightOfAccessDecisionAugmentedDateOnly(RightOfAccessDecisionRaw):
    document_type: Literal[RightOfAccessDocumentType.application_received]
    extracted_data: Optional[DateOnly] = None


# Becomes a union discriminated on document_type when a second type arrives
RightOfAccessDecisionAugmented = RightOfAccessDecisionAugmentedDateOnly


def augmented_from_raw(
    raw: RightOfAccessDecisionRaw, extracted_data: BaseModel | None
) -> RightOfAccessDecisionAugmented:
    return RightOfAccessDecisionAugmented.model_validate(
        {
            **raw.model_dump(by_alias=True),
            "extracted_data": (
                extracted_data.model_dump(by_alias=True)
                if extracted_data is not None
                else None
            ),
        }
    )


right_of_access_decision_augmented_mapping = {
    **right_of_access_decision_raw_mapping,
    "extracted_data": {"properties": {"decision_date": {"type": "keyword"}}},
}


class RightOfAccessOutcome(BaseModel):
    """All decisions for one Right of Access case, merged."""

    id: str
    last_updated: datetime
    outcome_url: str
    outcome_title: str
    documents: dict[RightOfAccessDocumentType, Optional[str]]
    document_urls: dict[RightOfAccessDocumentType, Optional[str]]
    extracted_data: dict[RightOfAccessDocumentType, Optional[DateOnly]]
