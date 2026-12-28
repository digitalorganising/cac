from pipeline.disambiguation_request import disambiguation_request

ACCEPTANCE = {
    "id": "TUR1/0001(2025):acceptance_decision",
    "document_type": "acceptance_decision",
    "outcome_title": "Unite the Union & Wincanton Ltd",
    "extracted_data": {
        "decision_date": "2025-11-03",
        "bargaining_unit": {
            "description": "Transport clerks",
            "locations": ["Basingstoke"],
        },
    },
}


def test_request_from_an_acceptance_decision():
    request = disambiguation_request(ACCEPTANCE)
    assert request.model_dump() == {
        "name": "Wincanton Ltd",
        "unions": ["Unite the Union"],
        "application_date": "2025-11-03",
        "bargaining_unit": "Transport clerks",
        "locations": ["Basingstoke"],
    }


def test_no_request_without_extracted_data():
    assert disambiguation_request({**ACCEPTANCE, "extracted_data": None}) is None
