"""Reading and writing company records, and outcome links on augmented decisions."""

from typing import Callable, Optional

from opensearchpy.exceptions import ConflictError, NotFoundError

from company_disambiguator.records import CompanyRecord

# Suffixed like the recognition indices it serves: companies-1012
COMPANIES_NAMESPACE = "companies"
MAPPING_PATH = "./index_mappings/companies.json"


async def get_record(client, index: str, slug: str) -> Optional[CompanyRecord]:
    try:
        res = await client.get(index=index, id=slug)
    except NotFoundError:
        return None
    return CompanyRecord.model_validate(res["_source"])


async def find_by_number(
    client, index: str, companies_house_number: str
) -> Optional[CompanyRecord]:
    res = await client.search(
        index=index,
        body={
            "size": 1,
            "query": {"term": {"companies_house_number": companies_house_number}},
        },
    )
    hits = res["hits"]["hits"]
    return CompanyRecord.model_validate(hits[0]["_source"]) if hits else None


async def _create_or_match(
    client,
    index: str,
    record: CompanyRecord,
    fallback_slug: str,
    is_same: Callable[[CompanyRecord], bool],
) -> CompanyRecord:
    """Create the record under its slug, or under fallback_slug if another entity
    has that one. The Step Function disambiguates several outcomes at once, so two
    runs can create the same record together: the loser returns the winner's."""
    for slug in (record.id, fallback_slug):
        candidate = record.model_copy(update={"id": slug})
        try:
            await client.index(
                index=index,
                id=slug,
                body=candidate.model_dump(mode="json", exclude_none=True),
                op_type="create",
                refresh=True,
            )
            return candidate
        except ConflictError:
            existing = await get_record(client, index, slug)
            if is_same(existing):
                return existing
    raise RuntimeError(f"No free slug for {record.label}")


async def save_identified(client, index: str, record: CompanyRecord) -> CompanyRecord:
    """Save a Companies House company's record, appending its number to the slug if
    another company has that slug."""
    number = record.companies_house_number
    return await _create_or_match(
        client,
        index,
        record,
        f"{record.id}-{number.lower()}",
        lambda existing: existing.companies_house_number == number,
    )


async def save_unidentified(client, index: str, record: CompanyRecord) -> CompanyRecord:
    """Save an unidentified employer's record, or return the one with its slug:
    names with the same slug are the same employer."""
    return await _create_or_match(
        client,
        index,
        record,
        f"{record.id}-2",
        lambda existing: existing.type == "unidentified",
    )


async def write_link(client, decision_index: str, decision_id: str, slug: str) -> None:
    """Point the decision at the company record."""
    await client.update(
        index=decision_index,
        id=decision_id,
        body={"doc": {"company": slug}},
        refresh=True,
    )
