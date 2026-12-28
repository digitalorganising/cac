import os

# Importing the BAML client and Companies House modules reads secrets, so give
# them dummy settings, as test_retry_client does
os.environ.setdefault("GOOGLE_API_KEY", "1234567890")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from baml_client import types as baml_types  # noqa: E402
from company_fakes import FakeCompaniesHouse, FakeLLM, FakeOpenSearch  # noqa: E402

from company_disambiguator.disambiguate import link_company  # noqa: E402
from company_disambiguator.records import DisambiguateCompanyRequest  # noqa: E402

COMPANIES = "companies-test"
DECISIONS = "recognition-augmented-test"
DECISION_ID = "TUR1/0001(2025):acceptance_decision"

WINCANTON = {
    "company_number": "04178808",
    "company_type": "ltd",
    "title": "WINCANTON LIMITED",
    "sic_codes": ["49410"],
    "previous_company_names": [{"name": "WINCANTON PLC"}],
}


def request(name="Wincanton Ltd"):
    return DisambiguateCompanyRequest(
        name=name,
        unions=["Unite the Union"],
        application_date="2025-11-03",
        bargaining_unit="Transport clerks",
        locations=["Basingstoke"],
    )


def opensearch(company=None):
    client = FakeOpenSearch()
    client.docs[(DECISIONS, DECISION_ID)] = {
        "reference": "TUR1/0001(2025)",
        "company": company,
    }
    return client


def identified(number="04178808"):
    return baml_types.IdentifiedCompany(type="identified", company_number=number)


def charity():
    return baml_types.UnidentifiedCompany(
        type="unidentified", subtype="Charity", sic_codes=[]
    )


async def link(client, llm, *, name="Wincanton Ltd", results=None, force=False):
    companies_house = FakeCompaniesHouse(results or {"Wincanton": [WINCANTON]})
    return await link_company(
        client,
        companies_house,
        llm,
        request(name),
        companies_index=COMPANIES,
        decision_index=DECISIONS,
        decision_id=DECISION_ID,
        force=force,
    )


def link_of(client):
    return client.source(DECISIONS, DECISION_ID)["company"]


async def test_creates_a_record_for_a_new_company_and_links_it():
    client = opensearch()
    assert await link(client, FakeLLM([identified()])) == "wincanton"
    assert link_of(client) == "wincanton"
    assert client.source(COMPANIES, "wincanton") == {
        "id": "wincanton",
        "label": "Wincanton Ltd",
        "type": "identified",
        "companies_house_number": "04178808",
        "registered_name": "WINCANTON LIMITED",
        "industrial_classifications": [
            {
                "sic_code": "49410",
                "description": "Freight transport by road",
                "section": "Transportation and storage",
            }
        ],
        "alternative_names": ["WINCANTON PLC"],
    }


async def test_links_an_existing_company_to_its_record():
    client = opensearch()
    await link(client, FakeLLM([identified()]))
    client.docs[(DECISIONS, DECISION_ID)] = {"reference": "TUR1/0002(2025)"}

    slug = await link(
        client,
        FakeLLM([identified()]),
        name="Wincanton Group",
        results={"Wincanton Group": [WINCANTON]},
    )

    assert slug == "wincanton"
    assert [k for k in client.docs if k[0] == COMPANIES] == [(COMPANIES, "wincanton")]


async def test_appends_the_number_when_another_company_has_the_slug():
    client = opensearch()
    client.docs[(COMPANIES, "wincanton")] = {
        "id": "wincanton",
        "label": "Wincanton",
        "type": "identified",
        "companies_house_number": "99999999",
        "registered_name": "WINCANTON LIMITED",
    }
    assert await link(client, FakeLLM([identified()])) == "wincanton-04178808"


async def test_guesses_sic_codes_for_a_company_without_any():
    overseas = {
        "company_number": "FC011471",
        "company_type": "oversea-company",
        "title": "AMERICAN AIRLINES, INC.",
        "sic_codes": None,
    }
    guess = baml_types.GuessedSicCodes(
        type="unidentified", subtype="Unknown", sic_codes=["51101"], reason="Airline"
    )
    llm = FakeLLM([identified("FC011471")], guess=guess)
    client = opensearch()

    slug = await link(
        client,
        llm,
        name="American Airlines",
        results={"American Airlines": [overseas]},
    )

    assert slug == "american-airlines-inc"
    sics = client.source(COMPANIES, slug)["industrial_classifications"]
    assert [sic["sic_code"] for sic in sics] == ["51101"]


async def test_unidentified_employers_with_the_same_slug_share_a_record():
    client = opensearch()
    academy = "The British Academy"
    assert await link(client, FakeLLM([charity()]), name=academy) == "british-academy"
    client.docs[(DECISIONS, DECISION_ID)] = {"reference": "TUR1/0002(2025)"}

    slug = await link(client, FakeLLM([charity()]), name="British Academy")

    assert slug == "british-academy"
    assert client.source(COMPANIES, slug)["subtype"] == "Charity"


async def test_keeps_an_existing_link_without_disambiguating():
    # An LLM with no answers fails if asked
    assert await link(opensearch(company="wincanton"), FakeLLM([])) == "wincanton"


async def test_force_disambiguates_a_linked_decision_again():
    client = opensearch(company="somewhere-else")
    assert await link(client, FakeLLM([identified()]), force=True) == "wincanton"
    assert link_of(client) == "wincanton"
