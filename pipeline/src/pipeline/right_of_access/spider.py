from datetime import datetime

import scrapy
from dateutil.tz import gettz
from itemadapter import ItemAdapter

from ..services.opensearch_pipeline import OpensearchPipeline
from ..spider import govuk
from . import FIRST_YEAR
from .classifier import REFERENCE_PATTERN, get_document_type, parse_reference
from .types import RightOfAccessDecisionRaw

SECTION_ID = "right-of-access"


class RightOfAccessOpensearchPipeline(OpensearchPipeline):
    def id(self, item):
        return f"{item['reference']}:{item['document_type']}"

    def doc(self, item):
        data = {**ItemAdapter(item).asdict(), "id": self.id(item)}
        model = RightOfAccessDecisionRaw.model_validate(data)
        return model.model_dump(by_alias=True)


class RightOfAccessSpider(scrapy.Spider):
    """Scrapes the Right of Access sections of the yearly CAC outcome collections.

    Settings: RIGHT_OF_ACCESS.LAST_EVENT (ISO datetime string) — only cases whose
    collection list date is on or after it are fetched.
    """

    name = "right-of-access"

    @property
    def last_event(self) -> datetime:
        return datetime.fromisoformat(self.settings["RIGHT_OF_ACCESS"]["LAST_EVENT"])

    def current_year(self) -> int:
        return datetime.now(gettz("Europe/London")).year

    async def start(self):
        for year in range(FIRST_YEAR, self.current_year() + 1):
            yield scrapy.Request(
                url=f"{govuk.COLLECTION_URL_PREFIX}{year}", callback=self.parse_list
            )

    def parse_list(self, response):
        last_event = self.last_event
        for outcome_url, list_date in govuk.list_items(response, SECTION_ID):
            # List dates are ISO; don't use london_date, which parses day-first
            if datetime.fromisoformat(list_date) >= last_event:
                yield scrapy.Request(url=outcome_url, callback=self.parse_case)

    def parse_case(self, response):
        outcome_title = govuk.outcome_title(response)
        reference = parse_reference(govuk.reference_match(response, REFERENCE_PATTERN))
        if not reference:
            self.logger.warning(
                f"Could not parse reference for '{outcome_title}' at {response.url}"
            )
            reference = response.url

        known = []
        for title, link in govuk.attachment_links(response):
            document_type = get_document_type(title)
            if document_type is None:
                self.logger.warning(
                    f"Skipping unknown Right of Access document '{title}' at {response.url}"
                )
                continue
            known.append((document_type, link))

        for i, (document_type, link) in enumerate(known):
            common = {
                "reference": reference,
                "outcome_url": response.url,
                "outcome_title": outcome_title,
                "document_type": document_type,
            }
            # Only on the last document, to prevent unnecessary updates
            if i == len(known) - 1:
                common["last_updated"] = govuk.outcome_last_updated(response)
            yield response.follow(
                link[0], callback=self.parse_attachment, cb_kwargs=common
            )

    def parse_attachment(self, response, **common):
        yield {
            **common,
            "document_content": govuk.document_content(response).strip(),
            "document_url": response.url,
        }
