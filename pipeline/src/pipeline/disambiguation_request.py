"""What the company disambiguator is asked about an augmented decision."""

from typing import Optional

from company_disambiguator.records import DisambiguateCompanyRequest
from pipeline.transforms import get_parties
from pipeline.types.documents import DocumentType


def disambiguation_request(decision: dict) -> Optional[DisambiguateCompanyRequest]:
    """The employer to disambiguate for an augmented acceptance decision (the only
    kind disambiguated), or None for any other decision."""
    if decision["document_type"] != DocumentType.acceptance_decision.value:
        return None
    extracted_data = decision.get("extracted_data")
    if not extracted_data:
        return None
    parties = get_parties(decision["outcome_title"])
    bargaining_unit = extracted_data["bargaining_unit"]
    return DisambiguateCompanyRequest(
        name=parties["employer"],
        unions=parties["unions"],
        application_date=extracted_data["decision_date"],
        bargaining_unit=bargaining_unit["description"],
        locations=bargaining_unit.get("locations", None),
    )
