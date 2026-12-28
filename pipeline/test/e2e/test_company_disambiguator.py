from . import invoke_lambda, indexer

wincanton = {
    "name": "Wincanton Ltd",
    "unions": ["Unite the Union"],
    "application_date": "2025-11-03",
    "bargaining_unit": "Transport Clerical (AT4’s), M grade managers (M1 Grade Managers)",
    "locations": ["Sainsbury’s Basingstoke, Houndmills Rd, Basingstoke, RG21 6XW"],
}

decision = {
    "id": "TUR1/0001(2025):acceptance_decision",
    "reference": "TUR1/0001(2025)",
    "outcome_url": "https://example.com/o",
    "outcome_title": "Unite & Wincanton Ltd",
    "document_type": "acceptance_decision",
    "document_content": "…",
}


async def test_company_disambiguator(opensearch_client):
    """The Lambda finds the company, writes its record into the suffixed companies
    index (so the strict mapping accepts it) and links the decision to it."""
    index_for_test = indexer(opensearch_client)
    async with index_for_test(
        "recognition-augmented", initial_docs=[decision]
    ) as augmented, index_for_test("companies", suffix=augmented.suffix) as companies:
        result = await invoke_lambda(
            "company_disambiguator",
            {
                **wincanton,
                "ref": {"_id": decision["id"], "_index": augmented.index_name},
            },
        )

        assert result["company"] == "wincanton"
        linked = await opensearch_client.get(
            index=augmented.index_name, id=decision["id"]
        )
        assert linked["_source"]["company"] == "wincanton"
        record = await opensearch_client.get(index=companies.index_name, id="wincanton")
        assert record["_source"]["companies_house_number"] == "04178808"
        assert record["_source"]["label"] == "Wincanton Ltd"
