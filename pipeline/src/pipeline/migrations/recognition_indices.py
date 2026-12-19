"""Copy the old `outcomes-*` indices to their `recognition-*` names, without re-running the pipeline.

Clones by default (`_clone` copies mappings, settings and documents exactly, and needs a
read-only source). `method="reindex"` is the fallback if the cluster refuses `_clone`.
`method="copy"` scrolls the source and bulk-writes it from the client, for clusters
(like Bonsai) that refuse both; it also makes the source read-only first, so nothing
changes underneath it. Never deletes anything.
"""

import logging
from dataclasses import dataclass
from typing import Literal

from opensearchpy import AsyncOpenSearch, helpers

from pipeline.recognition_indices import (
    AUGMENTED_NAMESPACE,
    INDEXED_NAMESPACE,
    RAW_NAMESPACE,
    WITHDRAWALS_INDEX,
)

logger = logging.getLogger(__name__)

OLD_NAMESPACES = {
    "outcomes-raw": RAW_NAMESPACE,
    "outcomes-augmented": AUGMENTED_NAMESPACE,
    "outcomes-indexed": INDEXED_NAMESPACE,
}
OLD_WITHDRAWALS_INDEX = "application-withdrawals"

Status = Literal["planned", "copied", "skipped"]
Method = Literal["clone", "reindex", "copy"]

COPY_BATCH_SIZE = 500


class MigrationError(Exception):
    pass


@dataclass(frozen=True)
class PairResult:
    source: str
    dest: str
    status: Status
    count: int


def migration_pairs(suffix: str | None = "1012") -> list[tuple[str, str]]:
    def suffixed(name: str) -> str:
        return f"{name}-{suffix}" if suffix else name

    pairs = [(suffixed(old), suffixed(new)) for old, new in OLD_NAMESPACES.items()]
    return pairs + [(OLD_WITHDRAWALS_INDEX, WITHDRAWALS_INDEX)]


def rest_commands(source: str, dest: str) -> list[str]:
    return [
        f'PUT {source}/_settings {{"index.blocks.write": true}}',
        f"POST {source}/_clone/{dest}",
        f'PUT {dest}/_settings {{"index.blocks.write": null}}',
        f"GET _cat/count/{source},{dest}?v",
    ]


async def _count(client: AsyncOpenSearch, index: str) -> int:
    await client.indices.refresh(index=index)
    return (await client.count(index=index))["count"]


async def _clone(client: AsyncOpenSearch, source: str, dest: str):
    await client.indices.put_settings(index=source, body={"index.blocks.write": True})
    await client.indices.clone(index=source, target=dest)
    await client.indices.put_settings(index=dest, body={"index.blocks.write": None})


async def _reindex(client: AsyncOpenSearch, source: str, dest: str):
    mapping = (await client.indices.get_mapping(index=source))[source]["mappings"]
    await client.indices.create(index=dest, body={"mappings": mapping})
    await client.reindex(
        body={"source": {"index": source}, "dest": {"index": dest}},
        wait_for_completion=True,
        refresh=True,
    )


async def _copy(client: AsyncOpenSearch, source: str, dest: str):
    await client.indices.put_settings(index=source, body={"index.blocks.write": True})
    mapping = (await client.indices.get_mapping(index=source))[source]["mappings"]
    await client.indices.create(index=dest, body={"mappings": mapping})
    actions = (
        {"_index": dest, "_id": hit["_id"], "_source": hit["_source"]}
        async for hit in helpers.async_scan(
            client, index=source, size=COPY_BATCH_SIZE, preserve_order=False
        )
    )
    await helpers.async_bulk(client, actions, chunk_size=COPY_BATCH_SIZE)


async def _log_other_old_indices(client: AsyncOpenSearch, pairs):
    known = {source for source, _ in pairs}
    try:
        found = await client.indices.get(index="outcomes-*")
    except Exception:  # no matches, or not permitted: logging only
        return
    for name in sorted(set(found) - known):
        logger.warning(f"Not migrating {name} (not in the migration list)")


async def migrate(
    client: AsyncOpenSearch,
    pairs: list[tuple[str, str]],
    *,
    apply: bool,
    method: Method = "clone",
) -> list[PairResult]:
    missing = [s for s, _ in pairs if not await client.indices.exists(index=s)]
    if missing:
        raise MigrationError(f"Source indices not found: {', '.join(missing)}")
    await _log_other_old_indices(client, pairs)

    results = []
    for source, dest in pairs:
        source_count = await _count(client, source)
        if await client.indices.exists(index=dest):
            dest_count = await _count(client, dest)
            if dest_count != source_count:
                raise MigrationError(
                    f"{dest} already exists with {dest_count} docs "
                    f"but {source} has {source_count}; not touching it. "
                    f"Delete {dest} and re-run if it is a partial or empty copy."
                )
            if apply:  # a previous run may have stopped before unblocking dest
                await client.indices.put_settings(
                    index=dest, body={"index.blocks.write": None}
                )
            results.append(PairResult(source, dest, "skipped", dest_count))
            continue
        if not apply:
            results.append(PairResult(source, dest, "planned", source_count))
            continue

        copy = {"clone": _clone, "reindex": _reindex, "copy": _copy}[method]
        await copy(client, source, dest)
        dest_count = await _count(client, dest)
        if dest_count != source_count:
            raise MigrationError(
                f"{dest} has {dest_count} docs after copy, {source} has {source_count}"
            )
        results.append(PairResult(source, dest, "copied", dest_count))
    return results
