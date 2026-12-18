from pathlib import Path

import pytest
from scrapy.http import HtmlResponse, Request

FIXTURES = Path(__file__).parent / "fixtures" / "govuk"

_RTA_CASE_URL = "https://www.gov.uk/government/publications/cac-outcome-equality-for-workers-union-country-style-foods"

# Saved GOV.UK pages, keyed by fixture file name, with the URL each was fetched from
GOVUK_PAGES = {
    "cac-outcomes-2026.html": "https://www.gov.uk/government/collections/cac-outcomes-2026",
    "cac-outcomes-2025.html": "https://www.gov.uk/government/collections/cac-outcomes-2025",
    "rta-case.html": _RTA_CASE_URL,
    "rta-application-progress.html": _RTA_CASE_URL + "/application-progress",
    "recognition-case.html": "https://www.gov.uk/government/publications/cac-outcome-unite-the-union-natures-grub-limited",
}


@pytest.fixture
def govuk_page():
    """Factory: govuk_page(name, body=None) -> HtmlResponse for a saved GOV.UK page."""

    def make(name: str, body: str | None = None) -> HtmlResponse:
        url = GOVUK_PAGES[name]
        if body is None:
            body = (FIXTURES / name).read_text()
        return HtmlResponse(url=url, body=body, encoding="utf-8", request=Request(url))

    return make


@pytest.fixture
def govuk_fixture_text():
    return lambda name: (FIXTURES / name).read_text()
