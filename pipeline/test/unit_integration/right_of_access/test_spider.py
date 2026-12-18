import logging

from scrapy.crawler import Crawler

from pipeline.right_of_access.documents import RightOfAccessDocumentType
from pipeline.right_of_access.spider import (
    RightOfAccessOpensearchPipeline,
    RightOfAccessSpider,
)

CASE_URL = "https://www.gov.uk/government/publications/cac-outcome-equality-for-workers-union-country-style-foods"


def make_spider(last_event: str) -> RightOfAccessSpider:
    crawler = Crawler(
        RightOfAccessSpider, {"RIGHT_OF_ACCESS": {"LAST_EVENT": last_event}}
    )
    return RightOfAccessSpider.from_crawler(crawler)


def slugs(requests):
    return {r.url.rsplit("/", 1)[-1] for r in requests}


def test_parse_list_yields_all_cases_since_fallback(govuk_page):
    spider = make_spider("2026-01-01T00:00:00+00:00")
    requests = list(spider.parse_list(govuk_page("cac-outcomes-2026.html")))
    assert len(requests) == 21
    assert all(r.callback == spider.parse_case for r in requests)


def test_parse_list_respects_last_event(govuk_page):
    spider = make_spider("2026-12-10T00:00:00+00:00")
    requests = list(spider.parse_list(govuk_page("cac-outcomes-2026.html")))
    assert slugs(requests) == {
        "cac-outcome-equity-anton-benson-productions",
        "cac-outcome-equality-for-workers-union-applelec-sign",
        "cac-outcome-unison-fc-summerhill-nh-ltd",
    }


def test_list_dates_parsed_as_iso(govuk_page):
    # Day-first parsing would read 2026-12-04 as 12 April and drop these
    spider = make_spider("2026-12-04T00:00:00+00:00")
    found = slugs(spider.parse_list(govuk_page("cac-outcomes-2026.html")))
    assert "cac-outcome-unison-yorkare-homes-limited" in found
    assert (
        "cac-outcome-unite-the-union-amnesty-international-limited-international-secretariat"
        in found
    )
    # Dated 3 December, before the last event
    assert "cac-outcome-equity-enchanted-entertainment-ltd" not in found


def test_parse_list_without_section_yields_nothing(govuk_page):
    spider = make_spider("2026-01-01T00:00:00+00:00")
    assert list(spider.parse_list(govuk_page("cac-outcomes-2025.html"))) == []


def test_parse_case_yields_application_progress(govuk_page):
    spider = make_spider("2026-01-01T00:00:00+00:00")
    response = govuk_page("rta-case.html")
    requests = list(spider.parse_case(response))
    assert len(requests) == 1
    assert requests[0].url == CASE_URL + "/application-progress"
    assert requests[0].callback == spider.parse_attachment
    last_updated = response.css(
        "meta[name='govuk:public-updated-at']::attr(content)"
    ).get()
    assert requests[0].cb_kwargs == {
        "reference": "FTA/01/2026",
        "outcome_url": CASE_URL,
        "outcome_title": "Equality for Workers Union & Country Style Foods",
        "document_type": RightOfAccessDocumentType.application_received,
        "last_updated": last_updated,
    }


def test_unknown_attachment_skipped(govuk_page, govuk_fixture_text, caplog):
    body = govuk_fixture_text("rta-case.html")
    # Raw text of the single attachment section (parsel's .get() re-serialises)
    start = body.index(
        '<section data-module="ga4-link-tracker" class="gem-c-attachment'
    )
    end = body.index("</section>", start) + len("</section>")
    section = body[start:end]
    assert "Application Progress" in section
    mystery = section.replace("Application Progress", "Mystery Decision")
    # Mystery attachment listed last, so last_updated must move to the known one
    response = govuk_page(
        "rta-case.html", body=body.replace(section, section + mystery)
    )
    spider = make_spider("2026-01-01T00:00:00+00:00")
    with caplog.at_level(logging.WARNING):
        requests = list(spider.parse_case(response))
    assert len(requests) == 1
    assert "last_updated" in requests[0].cb_kwargs
    assert "Mystery Decision" in caplog.text


def test_missing_reference_falls_back_to_url(govuk_page, govuk_fixture_text, caplog):
    body = govuk_fixture_text("rta-case.html").replace("FTA/01/2026", "???")
    response = govuk_page("rta-case.html", body=body)
    spider = make_spider("2026-01-01T00:00:00+00:00")
    with caplog.at_level(logging.WARNING):
        requests = list(spider.parse_case(response))
    assert requests[0].cb_kwargs["reference"] == CASE_URL
    assert "reference" in caplog.text


def test_parse_attachment_item(govuk_page):
    spider = make_spider("2026-01-01T00:00:00+00:00")
    response = govuk_page("rta-application-progress.html")
    common = {
        "reference": "FTA/01/2026",
        "outcome_url": CASE_URL,
        "outcome_title": "Equality for Workers Union & Country Style Foods",
        "document_type": RightOfAccessDocumentType.application_received,
        "last_updated": "2026-11-24T07:01:30.000+00:00",
    }
    items = list(spider.parse_attachment(response, **common))
    assert len(items) == 1
    item = items[0]
    assert "received on 23 November 2026" in item["document_content"]
    assert item["document_url"] == response.url
    assert (
        RightOfAccessOpensearchPipeline.id(None, item)
        == "FTA/01/2026:application_received"
    )
    pipeline = RightOfAccessOpensearchPipeline(
        cluster_host=None, auth=None, index="right-of-access-raw"
    )
    doc = pipeline.doc(dict(item))
    assert doc["id"] == "FTA/01/2026:application_received"
    assert doc["document_type"] == "application_received"


async def test_start_requests_years(monkeypatch):
    spider = make_spider("2026-01-01T00:00:00+00:00")
    monkeypatch.setattr(spider, "current_year", lambda: 2027)
    requests = [r async for r in spider.start()]
    assert [r.url for r in requests] == [
        "https://www.gov.uk/government/collections/cac-outcomes-2026",
        "https://www.gov.uk/government/collections/cac-outcomes-2027",
    ]
    assert all(r.callback == spider.parse_list for r in requests)
