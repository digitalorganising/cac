from pydantic import ValidationError

from .documents import AccessDocumentType
from .types import AccessOutcome


async def fetch_decisions(client, *, index: str, reference: str) -> list[dict]:
    """Augmented decisions for one access outcome, in merge order."""
    res = await client.search(
        index=index,
        body={
            "size": len(AccessDocumentType) * 2,
            "query": {"term": {"reference": reference}},
            "sort": [
                {"last_updated": {"missing": "_first"}},
                {"document_type": {"order": "asc"}},
            ],
        },
    )
    return [hit["_source"] for hit in res["hits"]["hits"]]


def _merge(accumulator: dict, decision: dict) -> dict:
    decision = dict(decision)
    document_type = decision.pop("document_type")
    document_content = decision.pop("document_content", None)
    document_url = decision.pop("document_url", None)
    extracted_data = decision.pop("extracted_data", None)
    reference = decision.pop("reference")
    decision.pop("id", None)
    merged = {
        k: decision.get(k) if decision.get(k) is not None else accumulator.get(k)
        for k in accumulator.keys() | decision.keys()
    }
    return {
        **merged,
        "id": reference,
        "documents": {
            **accumulator.get("documents", {}),
            document_type: document_content,
        },
        "document_urls": {
            **accumulator.get("document_urls", {}),
            document_type: document_url,
        },
        "extracted_data": {
            **accumulator.get("extracted_data", {}),
            document_type: extracted_data,
        },
    }


def merge_decisions(decisions: list[dict]) -> AccessOutcome | None:
    """Fold an access outcome's augmented decisions into one document; None if incomplete."""
    if not decisions:
        return None
    merged = {}
    for decision in decisions:
        merged = _merge(merged, decision)
    if merged.get("last_updated") is None:
        print(f"Incomplete access outcome missing last_updated: {merged['id']}")
        return None
    try:
        return AccessOutcome.model_validate(merged)
    except ValidationError:
        print(f"Access outcome failed validation: {merged['id']}")
        raise
