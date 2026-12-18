from pipeline.right_of_access.merge import fetch_decisions, merge_decisions
from pipeline.right_of_access.transform import transform_for_index
from pipeline.services.opensearch_utils import get_mapping_from_path

from . import DocumentRef, RefEvent, client, lambda_friendly_run_async, map_doc


def reference_from_id(id):
    # rpartition rather than split in case the reference is a URL
    return id.rpartition(":")[0]


async def process_event(event: RefEvent):
    decision_ref = event.ref
    reference = reference_from_id(decision_ref.id)
    decisions = await fetch_decisions(
        client, index=decision_ref.index, reference=reference
    )
    outcome = merge_decisions(decisions)
    if outcome is None:
        print(f"No Right of Access case for {reference!r} (ref {decision_ref.id!r})")
        return None

    return await map_doc(
        outcome,
        DocumentRef(_id=outcome.id, _index=decision_ref.index),
        transform=transform_for_index,
        dest_namespace="right-of-access-indexed",
        dest_mapping=get_mapping_from_path(
            "./index_mappings/right_of_access_indexed.json"
        ),
    )


def handler(event, context):
    indexer_event = RefEvent.model_validate(event)
    return lambda_friendly_run_async(process_event(indexer_event))
