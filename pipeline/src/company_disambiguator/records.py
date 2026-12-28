"""Canonical company records: one per employer's legal identity, keyed by a slug."""

import re
import unicodedata
from typing import List, Literal, Optional

from baml_client.types import OtherEntityType
from pydantic import BaseModel

_LEGAL_SUFFIXES = {"limited", "ltd", "plc", "llp"}


class DisambiguateCompanyRequest(BaseModel):
    """What the disambiguator knows about an employer: from an acceptance decision
    and its outcome's title."""

    name: str
    unions: List[str]
    application_date: str
    bargaining_unit: str
    locations: Optional[List[str]] = None


class IndustrialClassification(BaseModel):
    """Industrial classification with SIC code details."""

    sic_code: str
    description: str
    section: str


class CompanyRecord(BaseModel):
    """One employer's legal identity: a Companies House company (identified), or an
    entity that isn't one, such as a charity or council (unidentified). Knows nothing
    about outcomes: outcomes point at records by slug."""

    id: str
    # The employer name in the title of the outcome that created the record
    label: str
    type: Literal["identified", "unidentified"]
    subtype: Optional[OtherEntityType] = None
    companies_house_number: Optional[str] = None
    registered_name: Optional[str] = None
    industrial_classifications: List[IndustrialClassification] = []
    # Previous registered names, from Companies House
    alternative_names: List[str] = []


def slugify(name: str) -> str:
    """A readable slug for a company name: "RAIMES, CLARK & COMPANY, LIMITED" →
    "raimes-clark-and-company". Drops a leading "the" and trailing legal suffixes."""
    ascii_name = (
        unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    )
    ascii_name = re.sub(r"['’]", "", ascii_name).replace("&", " and ")
    words = re.findall(r"[a-z0-9]+", ascii_name)
    if words and words[0] == "the":
        words = words[1:]
    while words and words[-1] in _LEGAL_SUFFIXES:
        words.pop()
    if not words:
        raise ValueError(f"Nothing to make a slug from in {name!r}")
    return "-".join(words)


def name_key(name: str) -> str:
    """What two names must share to count as the same name: their slug, so case,
    punctuation, "the" and legal suffixes don't matter."""
    try:
        return slugify(name)
    except ValueError:
        return name.strip().casefold()
