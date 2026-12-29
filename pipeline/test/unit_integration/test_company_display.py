from company_disambiguator.records import CompanyRecord
from pipeline.transforms import get_employer

GO_WEST = CompanyRecord.model_validate(
    {
        "id": "go-west-travel",
        "label": "Go West Travel Ltd",
        "type": "identified",
        "companies_house_number": "03117358",
        "registered_name": "GO WEST TRAVEL LIMITED",
        "industrial_classifications": [
            {
                "sic_code": "49390",
                "description": "Other passenger land transport",
                "section": "Transportation and storage",
            }
        ],
    }
)

ACADEMY = CompanyRecord.model_validate(
    {
        "id": "british-academy",
        "label": "The British Academy",
        "type": "unidentified",
        "subtype": "Charity",
    }
)


def test_identified_employer_display():
    assert get_employer("Norfolk Green", GO_WEST) == {
        "id": "go-west-travel",
        "name": "Norfolk Green",
        "type": "identified",
        "number": "03117358",
        "registeredName": "GO WEST TRAVEL LIMITED",
        "subtype": None,
        "sics": [
            {
                "code": "49390",
                "description": "Other passenger land transport",
                "section": "Transportation and storage",
            }
        ],
    }


def test_registered_name_only_when_it_differs_from_the_title_name():
    # Only written differently: the webapp shows nothing extra
    assert get_employer("Go West Travel Ltd", GO_WEST)["registeredName"] is None


def test_unidentified_employer_display_writes_every_key():
    # Partial updates keep keys left out, so a company that was identified before
    # would otherwise keep its number. No id: the webapp filters it by name.
    assert get_employer("British Academy", ACADEMY) == {
        "id": None,
        "name": "British Academy",
        "type": "unidentified",
        "number": None,
        "registeredName": None,
        "subtype": "Charity",
        "sics": [],
    }
