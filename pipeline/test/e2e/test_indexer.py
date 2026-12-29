from . import invoke_lambda, indexer, load_docs

test_withdrawal_docs = [
    {
        "id": "TUR1/1234(2025):application_withdrawn",
        "reference": "TUR1/1234(2025)",
        "document_type": "application_withdrawn",
        "outcome_title": "Test union & test employer",
        "last_updated": "2025-01-02T10:00:00Z",
        "document_content": "test",
        "document_url": "http://test.outcome/1234/withdrawn",
        "extracted_data": {
            "decision_date": "02 January 2025",
        },
    },
    {
        "id": "TUR1/1234(2025):application_received",
        "reference": "TUR1/1234(2025)",
        "document_type": "application_received",
        "outcome_title": "Test union & test employer",
        "document_content": "test",
        "document_url": "http://test.outcome/1234/received",
        "extracted_data": {
            "decision_date": "01 January 2025",
        },
    },
]

test_decision_docs = [
    {
        "id": "TUR1/1234(2025):application_withdrawn",
        "reference": "TUR1/1234(2025)",
        "last_updated": "2025-01-01",
        "outcome_url": "http://test.outcome/1234",
        "outcome_title": "Test union & test employer",
        "document_type": "application_withdrawn",
        "document_content": "test",
        "document_url": "http://test.outcome/1234/withdrawn",
        "extracted_data": None,
    },
    {
        "id": "TUR1/1057(2018):whether_to_ballot_decision",
        "reference": "TUR1/1057(2018)",
        "outcome_title": "UNISON & Abbey Healthcare",
        "outcome_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare",
        "document_type": "whether_to_ballot_decision",
        "document_content": "test",
        "document_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare/whether-to-ballot-decision",
        "extracted_data": {
            "decision_date": "23 July 2018",
            "decision_to_ballot": True,
            "majority_membership": False,
            "qualifying_conditions": [],
        },
    },
    {
        "id": "TUR1/1057(2018):acceptance_decision",
        "reference": "TUR1/1057(2018)",
        "outcome_title": "UNISON & Abbey Healthcare",
        "outcome_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare",
        "document_type": "acceptance_decision",
        "document_content": "test",
        "document_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare/acceptance-decision",
        "company": "abbey-healthcare",
        "extracted_data": {
            "decision_date": "17 July 2018",
            "bargaining_unit": {
                "claimed_membership": 46,
                "size": 115,
                "description": "All Abbey Healthcare employees , including home manager, working in the residential care home",
                "size_considered": True,
                "membership": 42,
                "locations": ["Farnworth Care Home, Church St, Bolton BL4 8AG"],
            },
            "success": True,
            "rejection_reasons": [],
            "application_date": "21 June 2018",
            "end_of_acceptance_period": "20 July 2018",
            "bargaining_unit_agreed": False,
            "petition_signatures": 81,
        },
    },
    {
        "id": "TUR1/1057(2018):recognition_decision",
        "reference": "TUR1/1057(2018)",
        "last_updated": "2018-09-20",
        "outcome_title": "UNISON & Abbey Healthcare",
        "outcome_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare",
        "document_type": "recognition_decision",
        "document_url": "https://www.gov.uk/government/publications/cac-outcome-unison-abbey-healthcare/recognition-decision",
        "document_content": "test",
        "extracted_data": {
            "decision_date": "20 September 2018",
            "union_recognized": False,
            "ballot": {
                "votes_against": 4,
                "eligible_workers": 115,
                "end_ballot_period": "14 September 2018",
                "spoiled_ballots": 0,
                "start_ballot_period": "28 August 2018",
                "votes_in_favor": 28,
            },
            "form_of_ballot": "Postal",
            "good_relations_contested": False,
        },
    },
]

test_company_docs = [
    {
        "id": "abbey-healthcare",
        "label": "Abbey Healthcare",
        "type": "identified",
        "companies_house_number": "05156742",
        "registered_name": "ABBEY HEALTHCARE (FARNWORTH) LIMITED",
        "industrial_classifications": [
            {
                "sic_code": "87100",
                "description": "Residential nursing care facilities",
                "section": "Human health and social work activities",
            }
        ],
    },
]


async def test_indexer(opensearch_client):
    index_for_test = indexer(opensearch_client)
    async with index_for_test(
        "recognition-augmented", initial_docs=test_decision_docs
    ) as augmented, index_for_test(
        "recognition-withdrawals", initial_docs=test_withdrawal_docs, no_suffix=True
    ) as withdrawals, index_for_test(
        "recognition-indexed", suffix=augmented.suffix
    ) as indexed, index_for_test(
        "companies", suffix=augmented.suffix, initial_docs=test_company_docs
    ):
        events = [
            {
                "ref": {
                    "_id": test_decision_docs[0]["id"],
                    "_index": augmented.index_name,
                },
            },
            {
                "ref": {
                    "_id": test_decision_docs[1]["id"],
                    "_index": augmented.index_name,
                },
            },
            {
                "ref": {
                    "_id": test_decision_docs[2]["id"],
                    "_index": augmented.index_name,
                }
            },
        ]
        for event in events:
            await invoke_lambda("recognition_indexer", event)

        results = await opensearch_client.search(index=indexed.index_name)
        hits = results["hits"]["hits"]

        assert len(hits) == 2
        merged_outcome = next(h for h in hits if h["_id"] == "TUR1/1057(2018)")
        withdrawn_outcome = next(h for h in hits if h["_id"] == "TUR1/1234(2025)")

        assert "display" in merged_outcome["_source"]
        assert "display" in withdrawn_outcome["_source"]

        employer = merged_outcome["_source"]["display"]["parties"]["employer"]
        assert employer["id"] == "abbey-healthcare"
        assert merged_outcome["_source"]["facet"]["parties.employer.id"] == (
            '{"value":"abbey-healthcare","label":"Abbey Healthcare"}'
        )
        assert employer["name"] == "Abbey Healthcare"
        assert employer["registeredName"] == "ABBEY HEALTHCARE (FARNWORTH) LIMITED"
        assert employer["number"] == "05156742"
        assert len(employer["sics"]) == 1
        assert employer["sics"][0]["code"] == "87100"
        withdrawn_employer = withdrawn_outcome["_source"]["display"]["parties"][
            "employer"
        ]
        assert withdrawn_employer == {
            "id": None,
            "name": "test employer",
            "type": None,
            "number": None,
            "registeredName": None,
            "subtype": None,
            "sics": [],
        }

        withdrawn_date = next(
            e
            for e in withdrawn_outcome["_source"]["display"]["events"]
            if e["type"]["value"] == "application_withdrawn"
        )["date"]
        assert withdrawn_date == "2025-01-02"
