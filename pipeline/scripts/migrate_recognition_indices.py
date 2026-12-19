#!/usr/bin/env -S uv run python
"""
Copy the old outcomes-* indices to their recognition-* names (no pipeline re-run).

Dry run by default: prints the plan and the equivalent REST commands, which can also be
pasted into the OpenSearch console. --apply performs the copy. Never deletes anything:
delete the old indices yourself once you're satisfied.

Example:

  uv run python scripts/migrate_recognition_indices.py
  uv run python scripts/migrate_recognition_indices.py --apply
  uv run python scripts/migrate_recognition_indices.py --apply --method reindex
  uv run python scripts/migrate_recognition_indices.py --apply --method copy  # Bonsai
"""

import argparse
import asyncio

from common import get_boto_session, get_opensearch_config
from pipeline.migrations.recognition_indices import (
    migrate,
    migration_pairs,
    rest_commands,
)
from pipeline.services.opensearch_utils import create_client


async def main():
    parser = argparse.ArgumentParser(
        description="Copy outcomes-* indices to recognition-* names."
    )
    parser.add_argument("--suffix", default="1012", help="Index suffix (default: 1012)")
    parser.add_argument(
        "--apply", action="store_true", help="Perform the copy (default: dry run)"
    )
    parser.add_argument(
        "--method",
        choices=["clone", "reindex", "copy"],
        default="clone",
        help=(
            "clone (default; makes the source read-only), reindex (fallback), or copy "
            "(scroll + bulk from this machine; makes the source read-only; for Bonsai, "
            "which refuses clone and reindex)"
        ),
    )
    args = parser.parse_args()
    pairs = migration_pairs(args.suffix)

    if not args.apply:
        print("# Equivalent REST commands (clone method):")
        for source, dest in pairs:
            print(*rest_commands(source, dest), sep="\n", end="\n\n")

    session = get_boto_session(role_session_name="migrate-recognition-indices")
    endpoint, auth = get_opensearch_config(session)
    client = create_client(cluster_host=endpoint, auth=auth, async_client=True)
    try:
        results = await migrate(client, pairs, apply=args.apply, method=args.method)
        for r in results:
            print(f"{r.status:8} {r.source} -> {r.dest} ({r.count} docs)")
        if not args.apply:
            print("\nDry run: nothing changed. Re-run with --apply to copy.")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())
