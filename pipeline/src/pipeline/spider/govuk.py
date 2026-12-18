"""Stateless helpers for parsing GOV.UK CAC outcome collection, publication and attachment pages."""

import os
import re
from urllib.parse import urlparse

import pymupdf
import pymupdf4llm
from markdownify import markdownify
from scrapy.exceptions import NotSupported

OUTCOME_URL_PREFIX = "https://www.gov.uk/government/publications/cac-outcome"
COLLECTION_URL_PREFIX = "https://www.gov.uk/government/collections/cac-outcomes-"


def is_outcome_page(url: str) -> bool:
    """True for a CAC outcome publication page (not one of its attachments)."""
    return url.startswith(OUTCOME_URL_PREFIX) and os.path.basename(
        urlparse(url).path
    ).startswith("cac-outcome")


def outcome_title(response) -> str:
    title = response.css("main#content h1::text").get().strip()
    return re.sub(r"^CAC Outcomes?:\s*", "", title, flags=re.RegexFlag.IGNORECASE)


def outcome_last_updated(response) -> str:
    return (
        response.css("meta[name='govuk:public-updated-at']::attr(content)")
        .get()
        .strip()
    )


def reference_match(response, pattern: str) -> str | None:
    return response.css("section#documents p::text").re_first(pattern)


def attachment_links(response):
    """(title, link selector) for each attachment listed on an outcome page."""
    links = []
    for document in response.css("section#documents > section"):
        link = document.css("h3 a")
        links.append((link.css("*::text").get().strip(), link))
    return links


def list_items(response, section_id: str) -> list[tuple[str, str]]:
    """(absolute outcome URL, raw datetime attribute) for each item in a collection section."""
    items = []
    for list_item in response.css(f"h3#{section_id} + div + div > ul > li"):
        link = list_item.css("div a")
        items.append(
            (
                response.urljoin(link.attrib["href"]),
                list_item.css("ul time::attr(datetime)").get(),
            )
        )
    return items


def html_content(response) -> str:
    content = response.css("main#content div#contents div.govspeak").get().strip()
    return markdownify(content)


def pdf_content(response) -> str:
    pdf = pymupdf.open(stream=response.body)
    return pymupdf4llm.to_markdown(pdf)


def document_content(response) -> str:
    """Markdown content of an attachment: HTML govspeak, PDF, or empty if neither."""
    try:
        return html_content(response)
    except NotSupported:
        if response.headers.get("Content-Type").decode() == "application/pdf":
            return pdf_content(response)
        return ""
