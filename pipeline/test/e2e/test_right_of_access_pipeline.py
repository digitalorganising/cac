from contextlib import asynccontextmanager

from . import invoke_lambda, indexer

RAW_DOC = {
    "id": "FTA/01/2026:application_received",
    "reference": "FTA/01/2026",
    "outcome_url": "https://www.gov.uk/government/publications/cac-outcome-unison-example-care-ltd",
    "outcome_title": "UNISON & Example Care Ltd",
    "document_type": "application_received",
    "last_updated": "2026-11-24T07:01:30Z",
    "document_content": "This application was received on 23 November 2026, and no decisions have yet been issued.",
    "document_url": "https://www.gov.uk/government/publications/cac-outcome-unison-example-care-ltd/application-progress",
}


@asynccontextmanager
async def pipeline_indices(opensearch_client, raw_docs):
    """Raw index seeded with raw_docs; augmented and indexed indices cleaned up after."""
    index_for_test = indexer(opensearch_client)
    async with index_for_test("right-of-access-raw", initial_docs=raw_docs) as raw:
        augmented = f"right-of-access-augmented-{raw.suffix}"
        indexed = f"right-of-access-indexed-{raw.suffix}"
        try:
            yield raw, augmented, indexed
        finally:
            for index in (augmented, indexed):
                if await opensearch_client.indices.exists(index=index):
                    await opensearch_client.indices.delete(index=index)


async def run_pipeline(raw_index):
    augmented_out = await invoke_lambda(
        "right_of_access_augmenter",
        {"ref": {"_id": RAW_DOC["id"], "_index": raw_index}},
    )
    indexed_out = await invoke_lambda(
        "right_of_access_indexer", {"ref": augmented_out["ref"]}
    )
    return augmented_out, indexed_out


async def test_augmenter_then_indexer(opensearch_client):
    async with pipeline_indices(opensearch_client, [RAW_DOC]) as (
        raw,
        augmented,
        indexed,
    ):
        augmented_out, indexed_out = await run_pipeline(raw.index_name)
        assert augmented_out["ref"]["_index"] == augmented

        augmented_doc = await opensearch_client.get(index=augmented, id=RAW_DOC["id"])
        assert (
            augmented_doc["_source"]["extracted_data"]["decision_date"] == "2026-11-23"
        )

        assert indexed_out["ref"] == {
            "_id": "FTA/01/2026",
            "_index": indexed,
            "passthrough": False,
        }
        doc = (await opensearch_client.get(index=indexed, id="FTA/01/2026"))["_source"]
        assert doc["display"]["keyDates"]["applicationReceived"] == "2026-11-23"
        assert doc["display"]["events"][0]["type"]["value"] == "application_received"
        assert doc["filter"]["parties.employer"] == "Example Care Ltd"


async def test_full_text_finds_employer(opensearch_client):
    async with pipeline_indices(opensearch_client, [RAW_DOC]) as (raw, _, indexed):
        await run_pipeline(raw.index_name)
        await opensearch_client.indices.refresh(index=indexed)
        res = await opensearch_client.search(
            index=indexed, body={"query": {"match": {"full_text": "Example Care"}}}
        )
        assert [h["_id"] for h in res["hits"]["hits"]] == ["FTA/01/2026"]


async def test_indexer_skips_incomplete(opensearch_client):
    raw_doc = {k: v for k, v in RAW_DOC.items() if k != "last_updated"}
    async with pipeline_indices(opensearch_client, [raw_doc]) as (raw, _, indexed):
        _, indexed_out = await run_pipeline(raw.index_name)
        assert indexed_out is None
        exists = await opensearch_client.indices.exists(index=indexed)
        if exists:
            assert not await opensearch_client.exists(index=indexed, id="FTA/01/2026")
