import re
from datetime import datetime, timezone

from pipeline.right_of_access.last_event import latest_indexed_update

from . import invoke_lambda, indexer, random_string

FILTER_MAPPING = {
    "properties": {"filter": {"properties": {"lastUpdated": {"type": "date"}}}}
}


async def test_latest_indexed_update_missing_index(opensearch_client):
    index = f"right-of-access-indexed-{random_string()}"
    assert await latest_indexed_update(opensearch_client, index) is None


async def test_latest_indexed_update_empty_index(opensearch_client):
    index = f"right-of-access-indexed-{random_string()}"
    await opensearch_client.indices.create(
        index=index, body={"mappings": FILTER_MAPPING}
    )
    try:
        assert await latest_indexed_update(opensearch_client, index) is None
    finally:
        await opensearch_client.indices.delete(index=index)


async def test_latest_indexed_update_max(opensearch_client):
    index = f"right-of-access-indexed-{random_string()}"
    await opensearch_client.indices.create(
        index=index, body={"mappings": FILTER_MAPPING}
    )
    try:
        for i, date in enumerate(["2026-11-24T10:00:00Z", "2026-12-17T09:00:00Z"]):
            await opensearch_client.index(
                index=index, id=str(i), body={"filter": {"lastUpdated": date}}
            )
        await opensearch_client.indices.refresh(index=index)
        assert await latest_indexed_update(opensearch_client, index) == datetime(
            2026, 12, 17, 9, 0, tzinfo=timezone.utc
        )
    finally:
        await opensearch_client.indices.delete(index=index)


async def test_right_of_access_scraper_normal(opensearch_client):
    index_for_test = indexer(opensearch_client)
    async with index_for_test("right-of-access-raw") as raw:
        result = await invoke_lambda(
            "right_of_access_scraper", {"limitItems": 1, "indexSuffix": raw.suffix}
        )
        assert len(result) >= 1
        for ref in result:
            assert re.match(r"^FTA/\d+/\d{4}:application_received$", ref["_id"])
            assert ref["_index"] == raw.index_name
        stored = await opensearch_client.get(index=raw.index_name, id=result[0]["_id"])
        assert "received on" in stored["_source"]["document_content"]


test_docs = [
    {
        "id": f"FTA/0{n}/2026:application_received",
        "reference": f"FTA/0{n}/2026",
        "outcome_url": f"https://example.com/outcome/{n}",
        "outcome_title": "Union & Employer",
        "document_type": "application_received",
        "document_content": "This application was received on 23 November 2026",
        "document_url": f"https://example.com/outcome/{n}/application-progress",
        "last_updated": "2026-11-24T10:00:00Z",
    }
    for n in (1, 2)
]


async def test_right_of_access_scraper_redrive(opensearch_client):
    index_for_test = indexer(opensearch_client)
    async with index_for_test("right-of-access-raw", initial_docs=test_docs) as raw:
        result = await invoke_lambda(
            "right_of_access_scraper",
            {
                "indexSuffix": raw.suffix,
                "redrive": {"complete": True, "augment": False},
            },
        )
        assert sorted(r["_id"] for r in result) == [d["id"] for d in test_docs]
        assert all(r["passthrough"] for r in result)
