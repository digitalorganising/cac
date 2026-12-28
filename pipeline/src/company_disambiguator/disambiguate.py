"""Disambiguation: which legal entity an employer name refers to, and linking the
decision to that entity's company record."""

import json
import os
import re
from typing import Any, List, Literal, Union

from baml_client.types import OtherEntityType
from pydantic import BaseModel

from company_disambiguator.records import (
    CompanyRecord,
    DisambiguateCompanyRequest,
    slugify,
)
from company_disambiguator.sic_codes import transform_sic_codes
from company_disambiguator.store import (
    find_by_number,
    save_identified,
    save_unidentified,
    write_link,
)

CANDIDATES_PER_SEARCH = 10

baml_options = {}
if os.getenv("MOCK_LLM"):
    baml_options["client"] = "FakeApiClient"


class Identified(BaseModel):
    """A Companies House company (including overseas companies' UK establishments)."""

    type: Literal["identified"] = "identified"
    # The chosen Companies House search result, with its profile fields
    candidate: dict[str, Any]


class Unidentified(BaseModel):
    """Not a Companies House company: a charity, council, school, or unknown."""

    type: Literal["unidentified"] = "unidentified"
    subtype: OtherEntityType
    sic_codes: List[str] = []


Disambiguation = Union[Identified, Unidentified]

_NUMBERED = re.compile(r"\(\d+\)")
_BRACKETS = re.compile(r"[()\[\]]")
_TRADING_AS = re.compile(r"\s(?:t/a|trading as|operating as)\s.*$", re.IGNORECASE)
_LEGAL_SUFFIX = re.compile(r"[\s,]+(?:ltd|limited|plc|llp)\.?$", re.IGNORECASE)


def clean_query(name: str) -> str:
    """The employer name as a Companies House search term: without brackets (but
    keeping their words, often part of the registered name), the CAC's "(1)" case
    numbers, trading names, ampersands or a legal suffix, which all upset the search.
    "Veolia ES (UK) Limited" → "Veolia ES UK"."""
    query = _BRACKETS.sub(" ", _NUMBERED.sub(" ", name))
    query = _TRADING_AS.sub("", f" {query} ".rstrip())
    query = query.replace("&", " ")
    query = " ".join(query.split())
    previous = None
    while previous != query:
        previous = query
        query = _LEGAL_SUFFIX.sub("", query).strip(" ,")
    return query or name.strip()


def default_llm():
    from pipeline.services.baml import authenticated_client

    return authenticated_client


async def guess_sic_codes(request: DisambiguateCompanyRequest, llm=None) -> List[str]:
    """SIC codes the model thinks fit the employer, for entities Companies House
    has none for."""
    llm = llm or default_llm()
    guess = await llm.GuessSicCodes(
        name=request.name,
        unions=request.unions,
        bargaining_unit=request.bargaining_unit,
        locations=request.locations,
        baml_options=baml_options,
    )
    return guess.sic_codes


async def disambiguate_company(
    request: DisambiguateCompanyRequest,
    companies_house_client,
    llm=None,
) -> tuple[Disambiguation, dict[str, Any]]:
    """Which legal entity the request's employer is, and debug information about how
    that was decided. Searches Companies House at most twice: the cleaned employer
    name, then the model's suggestion if it asks for one."""
    llm = llm or default_llm()
    debug: dict[str, Any] = {"queries": []}
    candidates_by_number: dict[str, dict] = {}

    async def disambiguate_for(query: str, final_search: bool):
        debug["queries"].append(query)
        candidates = await companies_house_client.search(
            q=query, items_per_page=CANDIDATES_PER_SEARCH
        )
        candidates_by_number.update((c["company_number"], c) for c in candidates)
        debug.setdefault("candidates", []).append([c.get("title") for c in candidates])
        return await llm.DisambiguateCompany(
            candidates=json.dumps(candidates),
            name=request.name,
            unions=request.unions,
            application_date=request.application_date,
            bargaining_unit=request.bargaining_unit,
            locations=request.locations,
            final_search=final_search,
            baml_options=baml_options,
        )

    first_query = clean_query(request.name)
    answer = await disambiguate_for(first_query, final_search=False)
    if answer.type == "requires-new-search":
        debug["reason"] = answer.reason
        second_query = clean_query(answer.suggested_name)
        if second_query != first_query:
            answer = await disambiguate_for(second_query, final_search=True)

    if answer.type == "identified":
        candidate = candidates_by_number.get(answer.company_number)
        if candidate:
            return Identified(candidate=candidate), debug
        # The model gave a number it wasn't shown
        debug["unknown_number"] = answer.company_number
    if answer.type == "unidentified":
        return Unidentified(subtype=answer.subtype, sic_codes=answer.sic_codes), debug

    sic_codes = await guess_sic_codes(request, llm)
    return Unidentified(subtype="Unknown", sic_codes=sic_codes), debug


async def _identified(client, index, llm, request, candidate) -> CompanyRecord:
    number = candidate["company_number"]
    record = await find_by_number(client, index, number)
    if record is not None:
        return record
    # Overseas companies and LLPs have no SIC codes, so guess them
    sic_codes = candidate.get("sic_codes") or await guess_sic_codes(request, llm)
    try:
        slug = slugify(candidate["title"])
    except ValueError:
        slug = number.lower()
    record = CompanyRecord(
        id=slug,
        label=request.name,
        type="identified",
        companies_house_number=number,
        registered_name=candidate["title"],
        industrial_classifications=transform_sic_codes(sic_codes),
        alternative_names=[
            previous["name"]
            for previous in candidate.get("previous_company_names") or []
        ],
    )
    return await save_identified(client, index, record)


async def _unidentified(client, index, request, result: Unidentified) -> CompanyRecord:
    try:
        slug = slugify(request.name)
    except ValueError:
        slug = "employer"
    record = CompanyRecord(
        id=slug,
        label=request.name,
        type="unidentified",
        subtype=result.subtype,
        industrial_classifications=transform_sic_codes(result.sic_codes),
    )
    return await save_unidentified(client, index, record)


async def link_company(
    client,
    companies_house,
    llm,
    request: DisambiguateCompanyRequest,
    *,
    companies_index: str,
    decision_index: str,
    decision_id: str,
    force: bool,
) -> str:
    """Point the decision at its employer's company record, creating the record if
    needed, and return the record's slug.

    A decision that already points somewhere keeps its link unless force is set.
    Re-augmenting keeps the link too, so scheduled re-scrapes of open outcomes cost
    no disambiguation."""
    decision = (await client.get(index=decision_index, id=decision_id))["_source"]
    if decision.get("company") and not force:
        return decision["company"]

    result, debug = await disambiguate_company(request, companies_house, llm)
    # print, not logging.info: the Lambda runtime drops INFO logs
    print(json.dumps({"name": request.name, "result": result.model_dump(), **debug}))

    if isinstance(result, Identified):
        record = await _identified(
            client, companies_index, llm, request, result.candidate
        )
    else:
        record = await _unidentified(client, companies_index, request, result)

    await write_link(client, decision_index, decision_id, record.id)
    return record.id
