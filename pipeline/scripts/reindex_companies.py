#!/usr/bin/env -S uv run python
"""
Disambiguate recognition outcomes' employers again.

Finds acceptance decisions in recognition-augmented[-suffix] and invokes the
company-disambiguator Lambda on each with force, so it disambiguates afresh and
re-links the decision, even one already linked. Then redrive the outcomes
(passthrough) so the indexer picks up the new links.

Usage:
  uv run python scripts/reindex_companies.py '<query>'                    # query_string on the decisions
  uv run python scripts/reindex_companies.py '{"match":{"outcome_title":"Acme"}}'
  uv run python scripts/reindex_companies.py '{"term":{"company":"wincanton"}}'  # decisions linked to a record
  uv run python scripts/reindex_companies.py '<query>' --dry-run           # list them only
"""

import argparse
import json
import sys

from botocore.config import Config
from opensearchpy import helpers
from tqdm import tqdm

from common import get_boto_session, get_opensearch_config, index_name, parse_es_query

from pipeline.disambiguation_request import disambiguation_request
from pipeline.services.opensearch_utils import create_client

BOTO_TIMEOUT = 900  # seconds
DEFAULT_LAMBDA_NAME = "pipeline-company-disambiguator"


def decisions_query(query: str) -> dict:
    """Acceptance decisions matching the query."""
    return {
        "query": {
            "bool": {
                "must": [parse_es_query(query)["query"]],
                "filter": [{"term": {"document_type": "acceptance_decision"}}],
            }
        }
    }


def invoke_lambda_sync(session, function_name: str, event: dict) -> dict:
    """Synchronously invoke the company-disambiguator Lambda."""
    config = Config(connect_timeout=BOTO_TIMEOUT, read_timeout=BOTO_TIMEOUT)
    lambda_client = session.client("lambda", config=config)
    response = lambda_client.invoke(
        FunctionName=function_name,
        InvocationType="RequestResponse",
        Payload=json.dumps(event),
    )
    result = json.loads(response["Payload"].read().decode())
    if isinstance(result, dict) and "errorMessage" in result:
        raise RuntimeError(result.get("errorMessage"), result.get("stackTrace"))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__.strip().split("\n\n")[0])
    parser.add_argument(
        "query", help="Query on the decisions: query_string text or JSON"
    )
    parser.add_argument("--suffix", default="1012", help="Index suffix (default 1012)")
    parser.add_argument(
        "--dry-run", action="store_true", help="List the decisions without invoking"
    )
    args = parser.parse_args()

    session = get_boto_session(role_session_name="reindex-companies")
    endpoint, auth = get_opensearch_config(session)
    client = create_client(endpoint, auth, async_client=False)
    augmented_index = index_name("recognition-augmented", args.suffix)

    body = decisions_query(args.query)
    print(f"Query: {json.dumps(body)}", file=sys.stderr)
    events = []
    for hit in helpers.scan(client, index=augmented_index, query=body, size=500):
        request = disambiguation_request(hit["_source"])
        if request is None:
            print(f"Skipping {hit['_id']}: no extracted data", file=sys.stderr)
            continue
        events.append(
            {
                **request.model_dump(mode="json"),
                "ref": {"_id": hit["_id"], "_index": augmented_index},
                "force": True,
            }
        )
    print(f"Found {len(events)} decisions", file=sys.stderr)
    if args.dry_run:
        for event in events:
            print(f"{event['ref']['_id']}: {event['name']}")
        return

    for event in tqdm(events, desc="Disambiguating", unit="decision", file=sys.stderr):
        result = invoke_lambda_sync(session, DEFAULT_LAMBDA_NAME, event)
        tqdm.write(f"{event['ref']['_id']} → {result['company']}", file=sys.stderr)
    print(
        "Done. Redrive these outcomes (passthrough) so the indexer picks up the links.",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
