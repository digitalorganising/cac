from abc import ABC, abstractmethod
from itemadapter import ItemAdapter

from ..types.documents import DocumentType
import scrapy
from scrapy.http import TextResponse

from ..transforms.document_classifier import (
    get_document_type,
    should_get_content,
)
from ..transforms import normalize_reference
from ..services.opensearch_pipeline import OpensearchPipeline
from ..types.decisions import DecisionRaw
from . import govuk


class RecognitionOutcomeOpensearchPipeline(OpensearchPipeline):
    async def skip_item(self, item):
        match ItemAdapter(item)["document_type"]:
            case DocumentType.derecognition_decision:
                return "Skipping a derecognition decision"
            case _:
                False

    def id(self, item):
        return item["reference"] + ":" + item["document_type"]

    def doc(self, item):
        item["id"] = self.id(item)
        model = DecisionRaw.model_validate(ItemAdapter(item).asdict())
        return model.model_dump(by_alias=True)


class RecognitionOutcomeSpider(scrapy.Spider, ABC):
    outcome_url_prefix = govuk.OUTCOME_URL_PREFIX
    list_url_prefix = govuk.COLLECTION_URL_PREFIX

    @abstractmethod
    async def start(self):
        pass

    def parse(self, response, **kwargs):
        if govuk.is_outcome_page(response.url):
            yield from self.parse_outcome(response, **kwargs)
        else:
            yield from self.parse_document(response, **kwargs)

    def parse_outcome(self, response):
        outcome_last_updated = govuk.outcome_last_updated(response)
        outcome_title = govuk.outcome_title(response)
        reference = govuk.reference_match(
            response, r"^Ref:\s*(TUR\d+/\s?\d+[\/\(]\d+\)?).*"
        )
        if not reference:
            self.logger.warning(
                f"Could not parse reference for '{outcome_title}' at {response.url}"
            )
            reference = response.url
        else:
            reference = normalize_reference(reference)

        decision_links = govuk.attachment_links(response)
        for i, (document_title, decision_link) in enumerate(decision_links):
            document_type = get_document_type(document_title)
            common_fields = {
                "reference": reference,
                "outcome_url": response.url,
                "outcome_title": outcome_title,
                "document_type": document_type,
            }

            # Only put the last updated date on the last document
            # to prevent unnecessary updates
            if i == len(decision_links) - 1:
                common_fields["last_updated"] = outcome_last_updated

            if not should_get_content(document_type):
                document_url = response.urljoin(decision_link.attrib["href"])
                yield {
                    **common_fields,
                    "document_url": document_url,
                }
            else:
                yield from response.follow_all(
                    urls=decision_link,
                    cb_kwargs=common_fields,
                )

    def parse_document(self, response, **kwargs):
        content = govuk.document_content(response)
        # Bit of a hack, oops :)
        if kwargs["document_type"] == DocumentType.method_agreed and isinstance(
            response, TextResponse
        ):
            published_date = response.css(
                "meta[name='govuk:first-published-at']::attr(content)"
            ).get()
            content = f"First published at: {published_date}"
        yield {
            **kwargs,
            "document_content": content.strip(),
            "document_url": response.url,
        }
