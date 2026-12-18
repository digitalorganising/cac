from pipeline.access.augmentation import get_extracted_data
from pipeline.access.types import (
    AccessDecisionRaw,
    augmented_from_raw,
    access_decision_augmented_mapping,
)

from . import DocumentRef, RefEvent, client, lambda_friendly_run_async, map_doc


async def augment_doc(doc: AccessDecisionRaw):
    extracted_data = get_extracted_data(doc.document_type, doc.document_content)
    return augmented_from_raw(doc, extracted_data).model_dump(by_alias=True)


async def process_ref(ref: DocumentRef):
    src = await client.get(index=ref.index, id=ref.id)
    decision = AccessDecisionRaw.model_validate(src["_source"])
    return await map_doc(
        decision,
        ref,
        transform=augment_doc,
        dest_namespace="access-augmented",
        dest_mapping={
            "dynamic": "strict",
            "properties": access_decision_augmented_mapping,
        },
    )


def handler(event, context):
    augmenter_event = RefEvent.model_validate(event)
    return lambda_friendly_run_async(process_ref(augmenter_event.ref))
