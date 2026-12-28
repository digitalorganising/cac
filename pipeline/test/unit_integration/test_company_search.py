import os

# Importing the BAML client and Companies House modules reads secrets, so give
# them dummy settings, as test_retry_client does
os.environ.setdefault("GOOGLE_API_KEY", "1234567890")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

import pytest  # noqa: E402
from baml_client import types as baml_types  # noqa: E402

from company_fakes import FakeCompaniesHouse, FakeLLM  # noqa: E402
from company_disambiguator.disambiguate import (  # noqa: E402
    Identified,
    Unidentified,
    clean_query,
    disambiguate_company,
)
from company_disambiguator.records import DisambiguateCompanyRequest  # noqa: E402


@pytest.mark.parametrize(
    "name,query",
    [
        # Bracketed words are often part of the registered name: VEOLIA ES (UK) LIMITED
        ("Veolia ES (UK) Limited", "Veolia ES UK"),
        ("Don-Bur (Bodies & Trailers) Ltd", "Don-Bur Bodies Trailers"),
        # ...but a number in brackets is the CAC's count of cases with this employer
        ("Culina Logistics Limited (1)", "Culina Logistics"),
        ("Go West Travel Ltd t/a Norfolk Green", "Go West Travel"),
        ("Go West Travel Ltd T/A Norfolk Green", "Go West Travel"),
        ("ABC Services Limited trading as XYZ", "ABC Services"),
        ("Transdev Blazefield operating as Harrogate Bus", "Transdev Blazefield"),
        ("Marks & Spencer plc", "Marks Spencer"),
        ("Wincanton Ltd.", "Wincanton"),
        ("INTO University of Exeter LLP", "INTO University of Exeter"),
        ("Raimes, Clark & Company, Limited", "Raimes, Clark Company"),
        ("Workplace Solutions [Engie]", "Workplace Solutions Engie"),
        ("  Moreco   Group Ltd ", "Moreco Group"),
    ],
)
def test_clean_query(name, query):
    assert clean_query(name) == query


def test_clean_query_keeps_a_name_it_would_empty():
    assert clean_query("Limited") == "Limited"
    assert clean_query("(1)") == "(1)"


REQUEST = DisambiguateCompanyRequest(
    name="Don-Bur Ltd",
    unions=["Unite the Union"],
    application_date="2024-01-15",
    bargaining_unit="Production workers",
    locations=["Stoke-on-Trent"],
)


def identified(number):
    return baml_types.IdentifiedCompany(type="identified", company_number=number)


def new_search(name):
    return baml_types.RequiresNewSearch(
        type="requires-new-search", suggested_name=name, reason="Try another name"
    )


GUESS = baml_types.GuessedSicCodes(
    type="unidentified", subtype="Unknown", sic_codes=["29200"], reason="Trailers"
)

OVERSEAS = {
    "company_number": "FC011471",
    "company_type": "oversea-company",
    "title": "AMERICAN AIRLINES, INC.",
    "sic_codes": None,
}
DON_BUR = {
    "company_number": "01290032",
    "company_type": "ltd",
    "title": "DON-BUR (BODIES & TRAILERS) LIMITED",
    "sic_codes": ["29201"],
}


async def test_keeps_candidates_without_sic_codes():
    companies_house = FakeCompaniesHouse({"Don-Bur": [OVERSEAS, DON_BUR]})
    llm = FakeLLM([identified("FC011471")])
    result, _ = await disambiguate_company(REQUEST, companies_house, llm)
    assert result == Identified(candidate=OVERSEAS)
    assert '"FC011471"' in llm.calls[0][1]["candidates"]
    assert '"oversea-company"' in llm.calls[0][1]["candidates"]


async def test_second_search_uses_the_cleaned_suggestion():
    companies_house = FakeCompaniesHouse({"Don-Bur Bodies": [DON_BUR]})
    llm = FakeLLM([new_search("Don-Bur Bodies Ltd"), identified("01290032")])
    result, debug = await disambiguate_company(REQUEST, companies_house, llm)
    assert result == Identified(candidate=DON_BUR)
    assert [q for q, _ in companies_house.queries] == ["Don-Bur", "Don-Bur Bodies"]
    assert debug["queries"] == ["Don-Bur", "Don-Bur Bodies"]
    # Only the second search is the last, so only then may the model not ask again
    assert [kwargs["final_search"] for _, kwargs in llm.calls] == [False, True]


async def test_guesses_after_two_searches_without_a_third():
    companies_house = FakeCompaniesHouse({})
    llm = FakeLLM([new_search("Donbur"), new_search("Don Bur Group")], guess=GUESS)
    result, _ = await disambiguate_company(REQUEST, companies_house, llm)
    assert result == Unidentified(subtype="Unknown", sic_codes=["29200"])
    assert len(companies_house.queries) == 2
    assert [name for name, _ in llm.calls] == [
        "DisambiguateCompany",
        "DisambiguateCompany",
        "GuessSicCodes",
    ]


async def test_skips_a_second_search_identical_to_the_first():
    companies_house = FakeCompaniesHouse({})
    llm = FakeLLM([new_search("Don-Bur Ltd")], guess=GUESS)
    result, _ = await disambiguate_company(REQUEST, companies_house, llm)
    assert result == Unidentified(subtype="Unknown", sic_codes=["29200"])
    assert len(companies_house.queries) == 1


async def test_unidentified_answer_keeps_the_models_sic_codes():
    llm = FakeLLM(
        [
            baml_types.UnidentifiedCompany(
                type="unidentified", subtype="Charity", sic_codes=["94120"]
            )
        ]
    )
    result, _ = await disambiguate_company(REQUEST, FakeCompaniesHouse({}), llm)
    assert result == Unidentified(subtype="Charity", sic_codes=["94120"])


async def test_a_number_the_model_was_not_shown_is_unidentified():
    companies_house = FakeCompaniesHouse({"Don-Bur": [DON_BUR]})
    llm = FakeLLM([identified("99999999")], guess=GUESS)
    result, debug = await disambiguate_company(REQUEST, companies_house, llm)
    assert result == Unidentified(subtype="Unknown", sic_codes=["29200"])
    assert debug["unknown_number"] == "99999999"
