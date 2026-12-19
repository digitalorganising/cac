from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel

from ..types.decisions import DateOnly
from .documents import AccessDocumentType


class AccessDecisionRaw(BaseModel):
    id: str
    reference: str
    outcome_url: str
    outcome_title: str
    document_type: AccessDocumentType
    last_updated: Optional[datetime] = None
    document_content: Optional[str] = None
    document_url: Optional[str] = None


access_decision_raw_mapping = {
    "id": {"type": "keyword"},
    "reference": {"type": "keyword"},
    "last_updated": {"type": "date"},
    "outcome_url": {"type": "keyword"},
    "outcome_title": {"type": "text"},
    "document_type": {"type": "keyword"},
    "document_content": {"type": "text"},
    "document_url": {"type": "keyword"},
}


class AccessDecisionAugmentedDateOnly(AccessDecisionRaw):
    document_type: Literal[AccessDocumentType.application_received]
    extracted_data: Optional[DateOnly] = None


# Becomes a union discriminated on document_type when a second type arrives
AccessDecisionAugmented = AccessDecisionAugmentedDateOnly


def augmented_from_raw(
    raw: AccessDecisionRaw, extracted_data: BaseModel | None
) -> AccessDecisionAugmented:
    return AccessDecisionAugmented.model_validate(
        {
            **raw.model_dump(by_alias=True),
            "extracted_data": (
                extracted_data.model_dump(by_alias=True)
                if extracted_data is not None
                else None
            ),
        }
    )


access_decision_augmented_mapping = {
    **access_decision_raw_mapping,
    "extracted_data": {"properties": {"decision_date": {"type": "keyword"}}},
}


class AccessOutcome(BaseModel):
    """All decisions for one access outcome, merged."""

    id: str
    last_updated: datetime
    outcome_url: str
    outcome_title: str
    documents: dict[AccessDocumentType, Optional[str]]
    document_urls: dict[AccessDocumentType, Optional[str]]
    extracted_data: dict[AccessDocumentType, Optional[DateOnly]]
