"""The recognition scraper Lambda must fail when the webapp API fails.

Scrapy swallows exceptions raised in `Spider.start()`, so this runs the real
handler (in a subprocess, as it installs its own reactor) rather than calling
the spider's API methods directly.
"""

import json
import os
import subprocess
import sys

from . import random_string

HANDLER_SCRIPT = """
import json, sys
from lambdas.recognition_scraper import handler
print(json.dumps(handler(json.loads(sys.argv[1]), None)))
"""


def run_handler(event: dict, api_base: str) -> subprocess.CompletedProcess:
    env = {
        **os.environ,
        "API_BASE": api_base,
        "OPENSEARCH_ENDPOINT": "http://localhost:9200",
        "AWS_ACCESS_KEY_ID": "test",
        "AWS_SECRET_ACCESS_KEY": "test",
        "AWS_DEFAULT_REGION": "eu-west-1",
    }
    return subprocess.run(
        [sys.executable, "-c", HANDLER_SCRIPT, json.dumps(event)],
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )


async def test_handler_fails_when_api_unreachable(opensearch_client):
    suffix = random_string()
    try:
        result = run_handler({"indexSuffix": suffix}, api_base="http://127.0.0.1:1")
        assert result.returncode != 0, result.stdout
        assert "ConnectError" in result.stderr
    finally:
        index = f"recognition-raw-{suffix}"
        if await opensearch_client.indices.exists(index=index):
            await opensearch_client.indices.delete(index=index)
