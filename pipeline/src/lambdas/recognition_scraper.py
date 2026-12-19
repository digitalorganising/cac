import logging
import os
from datetime import timedelta
from typing import Optional

import crochet
from pydantic import BaseModel
from scrapy.crawler import CrawlerRunner, Crawler
from scrapy.utils.reactor import install_reactor
from scrapy.utils.log import configure_logging
from scrapy import signals

from pipeline.services.secrets import secrets_store
from pipeline.spider.updated_recognition_outcomes import (
    bypass_headers,
    UpdatedRecognitionOutcomesSpider,
)
from pipeline.spider.recognition_outcome_spider import (
    RecognitionOutcomeOpensearchPipeline,
)
from pipeline.types.decisions import decision_raw_mapping
from pipeline.recognition_indices import RAW_NAMESPACE

from .scraping import Redrive, do_redrive, int_env, log_settings

# Install the asyncio reactor for Lambda compatibility
install_reactor("twisted.internet.asyncioreactor.AsyncioSelectorReactor")
crochet.setup()

logging.getLogger().handlers.clear()
configure_logging(log_settings)


class RecognitionScraperEvent(BaseModel):
    indexSuffix: Optional[str] = None
    limitItems: Optional[int] = None
    forceLastEvent: Optional[str] = None
    redrive: Optional[Redrive] = None


def handler(event, context):
    scraper_event = RecognitionScraperEvent.model_validate(event)
    index_suffix = scraper_event.indexSuffix
    index = f"{RAW_NAMESPACE}-{index_suffix}" if index_suffix else RAW_NAMESPACE

    if scraper_event.redrive:
        return do_redrive(scraper_event.redrive, index)

    references = []

    def add_ref(item):
        id = RecognitionOutcomeOpensearchPipeline.id(None, item)
        references.append(
            {
                "_id": id,
                "_index": index,
            }
        )

    @crochet.wait_for(timeout=60 * 60)  # More than the maximum possible lambda timeout
    def run_spider():
        age_limit_days = int_env("UNTERMINATED_RECOGNITION_OUTCOMES_AGE_LIMIT_DAYS")
        settings = {
            "ITEM_PIPELINES": {
                RecognitionOutcomeOpensearchPipeline: 100,
            },
            "RECOGNITION": {
                "API_BASE": os.getenv("API_BASE"),
                "API_HEADERS": bypass_headers(
                    os.getenv("API_BYPASS_SECRET"), secrets_store.get_secret_string
                ),
                "START_DATE": "2014-01-01",
                "UNTERMINATED_RECOGNITION_OUTCOMES_AGE_LIMIT": (
                    timedelta(days=age_limit_days) if age_limit_days else None
                ),
                "FORCE_LAST_EVENT": scraper_event.forceLastEvent,
            },
            "OPENSEARCH": {
                "INDEX": index,
                "MAPPING": {"dynamic": "strict", "properties": decision_raw_mapping},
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
        crawler = Crawler(UpdatedRecognitionOutcomesSpider, settings)
        crawlers.append(crawler)
        crawler.signals.connect(add_ref, signal=signals.item_scraped)
        runner = CrawlerRunner(settings)
        return runner.crawl(crawler)

    crawlers = []
    run_spider()
    # A webapp API failure must fail the Lambda (and so alert), not end the crawl early
    start_error = crawlers[0].spider.start_error if crawlers[0].spider else None
    if start_error is not None:
        raise start_error
    logging.info(f"Scraped {len(references)} decisions")
    return references
