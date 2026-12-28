from pipeline.decisions_to_recognition_outcomes import (
    merge_decisions_to_recognition_outcome,
)
from pipeline.services.opensearch_utils import get_mapping_from_path
from pipeline.transforms import transform_for_index
from pipeline.transforms.events import InvalidEventError
from pipeline.recognition_indices import (
    INDEXED_MAPPING_PATH,
    INDEXED_NAMESPACE,
    WITHDRAWALS_INDEX,
)

from company_disambiguator.store import COMPANIES_NAMESPACE
from . import (
    RefEvent,
    client,
    DocumentRef,
    destination_index,
    lambda_friendly_run_async,
    map_doc,
)


def transform_if_possible(outcome):
    try:
        return transform_for_index(outcome)
    except InvalidEventError as e:
        print(f"Invalid event error: {e}")
        return None


def reference_from_id(id):
    # rpartition rather than split in case the ID is a URI with a scheme...
    return id.rpartition(":")[0]


async def process_event(event: RefEvent):
    decision_ref = event.ref
    outcome_reference = reference_from_id(decision_ref.id)
    outcome = await merge_decisions_to_recognition_outcome(
        client,
        index=decision_ref.index,
        non_pipeline_indices={WITHDRAWALS_INDEX},
        companies_index=destination_index(
            source_index=decision_ref.index, dest_namespace=COMPANIES_NAMESPACE
        ),
        reference=outcome_reference,
    )
    if outcome is None:
        print(
            f"No merged recognition outcome for reference {outcome_reference!r} (ref {decision_ref.id!r})"
        )
        return None

    write_ref = DocumentRef(
        _id=outcome.id,
        _index=decision_ref.index,
        passthrough=False,
    )
    return await map_doc(
        outcome,
        write_ref,
        transform=transform_if_possible,
        dest_namespace=INDEXED_NAMESPACE,
        dest_mapping=get_mapping_from_path(INDEXED_MAPPING_PATH),
    )


def handler(event, context):
    indexer_event = RefEvent.model_validate(event)
    return lambda_friendly_run_async(process_event(indexer_event))
