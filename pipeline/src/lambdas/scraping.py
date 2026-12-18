"""Shared by the scraper Lambdas: redrive handling and logging settings."""

import os
from typing import Optional

from opensearchpy import helpers
from pydantic import BaseModel

from pipeline.spider import QuietDroppedLogFormatter

from . import client, lambda_friendly_run_async

log_settings = {
    "LOG_LEVEL": "INFO",
    "LOG_FORMATTER": QuietDroppedLogFormatter,
}


class Redrive(BaseModel):
    complete: bool = False
    augment: bool = True
    ids: Optional[list[str]] = None


def int_env(name, default=None):
    value = os.getenv(name)
    if value is None:
        return default
    return int(value)


def do_redrive(redrive: Redrive, index: str):
    if redrive.ids and not redrive.complete:
        return [
            {"_id": id, "_index": index, "passthrough": not redrive.augment}
            for id in redrive.ids
        ]
    if redrive.complete:

        async def get_all_refs():
            refs = []
            async for doc in helpers.async_scan(client, index=index, size=20):
                refs.append(
                    {
                        "_id": doc["_id"],
                        "_index": doc["_index"],
                        "passthrough": not redrive.augment,
                    }
                )
            return refs

        return lambda_friendly_run_async(get_all_refs())
