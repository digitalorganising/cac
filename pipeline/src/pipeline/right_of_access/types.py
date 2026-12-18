from datetime import datetime
from typing import Optional

from pydantic import BaseModel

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
