import logging
import os
from typing import Optional

import crochet
from pydantic import BaseModel
from scrapy import signals
from scrapy.crawler import Crawler, CrawlerRunner
from scrapy.utils.log import configure_logging
from scrapy.utils.reactor import install_reactor

from pipeline.right_of_access import (
    INDEXED_NAMESPACE,
    RAW_NAMESPACE,
    index_name,
)
from pipeline.right_of_access.spider import (
    RightOfAccessOpensearchPipeline,
    RightOfAccessSpider,
)
from pipeline.right_of_access.types import right_of_access_decision_raw_mapping
from pipeline.right_of_access.last_event import (
    latest_indexed_update,
    resolve_last_event,
)

from . import client, lambda_friendly_run_async
from .scraping import Redrive, do_redrive, int_env, log_settings

# Install the asyncio reactor for Lambda compatibility
install_reactor("twisted.internet.asyncioreactor.AsyncioSelectorReactor")
crochet.setup()

logging.getLogger().handlers.clear()
configure_logging(log_settings)


class RightOfAccessScraperEvent(BaseModel):
    indexSuffix: Optional[str] = None
    limitItems: Optional[int] = None
    forceLastEvent: Optional[str] = None
    redrive: Optional[Redrive] = None


def get_last_event(event: RightOfAccessScraperEvent):
    latest = None
    if not event.forceLastEvent:
        indexed = index_name(INDEXED_NAMESPACE, event.indexSuffix)
        latest = lambda_friendly_run_async(latest_indexed_update(client, indexed))
    return resolve_last_event(event.forceLastEvent, latest)


def handler(event, context):
    scraper_event = RightOfAccessScraperEvent.model_validate(event)
    index = index_name(RAW_NAMESPACE, scraper_event.indexSuffix)

    if scraper_event.redrive:
        return do_redrive(scraper_event.redrive, index)

    last_event = get_last_event(scraper_event)
    logging.info(f"Looking for Right of Access cases updated since {last_event}")
    references = []

    def add_ref(item):
        id = RightOfAccessOpensearchPipeline.id(None, item)
        references.append({"_id": id, "_index": index})

    @crochet.wait_for(timeout=60 * 60)  # More than the maximum possible lambda timeout
    def run_spider():
        settings = {
            "ITEM_PIPELINES": {
                RightOfAccessOpensearchPipeline: 100,
            },
            "RIGHT_OF_ACCESS": {
                "LAST_EVENT": last_event.isoformat(),
            },
            "OPENSEARCH": {
                "INDEX": index,
                "MAPPING": {
                    "dynamic": "strict",
                    "properties": right_of_access_decision_raw_mapping,
                },
                "BATCH_SIZE": int_env("OPENSEARCH_BATCH_SIZE", 15),
                "CREDENTIALS_SECRET": os.getenv("OPENSEARCH_CREDENTIALS_SECRET"),
            },
            "EXTENSIONS": {
                "scrapy.extensions.closespider.CloseSpider": 100,
            },
            "CLOSESPIDER_ITEMCOUNT": scraper_event.limitItems,
            "CLOSESPIDER_ERRORCOUNT": 5,
            **log_settings,
        }
        crawler = Crawler(RightOfAccessSpider, settings)
        crawler.signals.connect(add_ref, signal=signals.item_scraped)
        runner = CrawlerRunner(settings)
        return runner.crawl(crawler)

    run_spider()
    logging.info(f"Scraped {len(references)} Right of Access decisions")
    return references
