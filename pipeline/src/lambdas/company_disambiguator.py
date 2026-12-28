import os

from pipeline.services.opensearch_utils import (
    ensure_index_mapping,
    get_mapping_from_path,
)
from company_disambiguator.companies_house import CompaniesHouseClient
from company_disambiguator.disambiguate import default_llm, link_company
from company_disambiguator.records import DisambiguateCompanyRequest
from company_disambiguator.store import COMPANIES_NAMESPACE, MAPPING_PATH
from . import lambda_friendly_run_async, client, DocumentRef, destination_index

companies_house_client = CompaniesHouseClient(base_url=os.getenv("CH_API_BASE"))


class CompanyDisambiguatorEvent(DisambiguateCompanyRequest):
    """The employer to disambiguate, and the augmented decision to link to it."""

    ref: DocumentRef
    force: bool = False


async def process_request(event: CompanyDisambiguatorEvent):
    companies_index = destination_index(
        source_index=event.ref.index, dest_namespace=COMPANIES_NAMESPACE
    )
    await ensure_index_mapping(
        client, companies_index, get_mapping_from_path(MAPPING_PATH)
    )
    slug = await link_company(
        client,
        companies_house_client,
        default_llm(),
        event,
        companies_index=companies_index,
        decision_index=event.ref.index,
        decision_id=event.ref.id,
        force=event.force,
    )
    return {"ref": event.ref.model_dump(by_alias=True), "company": slug}


def handler(event, context):
    payload = CompanyDisambiguatorEvent.model_validate(event)
    return lambda_friendly_run_async(process_request(payload))
