import pytest
from opensearchpy.exceptions import AuthorizationException, TransportError

from pipeline.migrations.recognition_indices import (
    MigrationError,
    migrate,
    migration_pairs,
    rest_commands,
)

from . import random_string

MAPPING = {"dynamic": "strict", "properties": {"title": {"type": "keyword"}}}


@pytest.fixture
async def indices(opensearch_client):
    """Factory for random-named test indices; deletes them all afterwards."""
    created = []

    async def make(n_docs: int | None = None) -> str:
        name = f"test-migrate-{random_string()}"
        created.append(name)
        if n_docs is not None:
            await opensearch_client.indices.create(
                index=name, body={"mappings": MAPPING}
            )
            for i in range(n_docs):
                await opensearch_client.index(
                    index=name, id=str(i), body={"title": f"doc {i}"}
                )
            await opensearch_client.indices.refresh(index=name)
        return name

    yield make
    for name in created:
        if await opensearch_client.indices.exists(index=name):
            await opensearch_client.indices.put_settings(
                index=name, body={"index.blocks.write": None}
            )
            await opensearch_client.indices.delete(index=name)


async def is_writable(client, index: str) -> bool:
    try:
        await client.index(index=index, body={"title": "probe"}, refresh=True)
        return True
    except (AuthorizationException, TransportError):
        return False


async def test_dry_run_writes_nothing(opensearch_client, indices):
    source, dest = await indices(3), await indices()
    results = await migrate(opensearch_client, [(source, dest)], apply=False)
    assert [(r.status, r.count) for r in results] == [("planned", 3)]
    assert not await opensearch_client.indices.exists(index=dest)
    assert await is_writable(opensearch_client, source)


@pytest.mark.parametrize("method", ["clone", "reindex", "copy"])
async def test_apply_copies_and_dest_is_writable(opensearch_client, indices, method):
    source, dest = await indices(3), await indices()
    results = await migrate(
        opensearch_client, [(source, dest)], apply=True, method=method
    )
    assert [(r.status, r.count) for r in results] == [("copied", 3)]
    source_mapping = await opensearch_client.indices.get_mapping(index=source)
    dest_mapping = await opensearch_client.indices.get_mapping(index=dest)
    assert dest_mapping[dest]["mappings"] == source_mapping[source]["mappings"]
    assert await is_writable(opensearch_client, dest)


async def test_clone_leaves_source_read_only(opensearch_client, indices):
    source, dest = await indices(3), await indices()
    await migrate(opensearch_client, [(source, dest)], apply=True)
    assert not await is_writable(opensearch_client, source)


async def test_copy_preserves_ids_and_documents_across_pages(
    opensearch_client, indices, monkeypatch
):
    # Bonsai refuses _clone and _reindex, so "copy" scrolls and bulk-writes itself
    import pipeline.migrations.recognition_indices as migration

    monkeypatch.setattr(migration, "COPY_BATCH_SIZE", 2)
    source, dest = await indices(5), await indices()
    await migrate(opensearch_client, [(source, dest)], apply=True, method="copy")

    async def docs(index):
        hits = await opensearch_client.search(index=index, body={"size": 100})
        return {h["_id"]: h["_source"] for h in hits["hits"]["hits"]}

    assert await docs(dest) == await docs(source)
    assert len(await docs(dest)) == 5


async def test_copy_leaves_source_read_only(opensearch_client, indices):
    source, dest = await indices(3), await indices()
    await migrate(opensearch_client, [(source, dest)], apply=True, method="copy")
    assert not await is_writable(opensearch_client, source)


async def test_rerun_skips_completed_pair(opensearch_client, indices):
    source, dest = await indices(3), await indices()
    await migrate(opensearch_client, [(source, dest)], apply=True)
    results = await migrate(opensearch_client, [(source, dest)], apply=True)
    assert [(r.status, r.count) for r in results] == [("skipped", 3)]


async def test_dest_count_mismatch_is_error(opensearch_client, indices):
    source, dest = await indices(3), await indices(1)
    with pytest.raises(MigrationError, match=dest) as error:
        await migrate(opensearch_client, [(source, dest)], apply=True)
    assert f"Delete {dest} and re-run" in str(error.value)
    assert (await opensearch_client.count(index=dest))["count"] == 1
    assert await is_writable(opensearch_client, source)


async def test_missing_source_fails_before_any_write(opensearch_client, indices):
    source, dest1, dest2 = await indices(3), await indices(), await indices()
    missing = f"test-migrate-missing-{random_string()}"
    with pytest.raises(MigrationError, match=missing):
        await migrate(
            opensearch_client, [(source, dest1), (missing, dest2)], apply=True
        )
    assert not await opensearch_client.indices.exists(index=dest1)
    assert await is_writable(opensearch_client, source)


def test_migration_pairs_production():
    assert migration_pairs("1012") == [
        ("outcomes-raw-1012", "recognition-raw-1012"),
        ("outcomes-augmented-1012", "recognition-augmented-1012"),
        ("outcomes-indexed-1012", "recognition-indexed-1012"),
        ("application-withdrawals", "recognition-withdrawals"),
    ]


def test_rest_commands():
    assert rest_commands("a", "b") == [
        'PUT a/_settings {"index.blocks.write": true}',
        "POST a/_clone/b",
        'PUT b/_settings {"index.blocks.write": null}',
        "GET _cat/count/a,b?v",
    ]


async def test_rerun_unblocks_dest_left_read_only(opensearch_client, indices):
    # e.g. a previous run was interrupted between the clone and the unblock
    source, dest = await indices(3), await indices()
    await migrate(opensearch_client, [(source, dest)], apply=True)
    await opensearch_client.indices.put_settings(
        index=dest, body={"index.blocks.write": True}
    )
    results = await migrate(opensearch_client, [(source, dest)], apply=True)
    assert [r.status for r in results] == ["skipped"]
    assert await is_writable(opensearch_client, dest)
