from scrapy import Request

from pipeline import london_date
from pipeline.spider.updated_recognition_outcomes import (
    UpdatedRecognitionOutcomesSpider,
)
from pipeline.types.documents import DocumentType

RECOGNITION_CASE_URL = "https://www.gov.uk/government/publications/cac-outcome-unite-the-union-natures-grub-limited"


def test_recognition_list_ignores_access(govuk_page):
    spider = UpdatedRecognitionOutcomesSpider()
    response = govuk_page("cac-outcomes-2026.html")
    results = list(
        spider.updated_outcomes_from_list(
            response, last_event=london_date("2026-01-01"), this_year=2026
        )
    )
    urls = [r.url for r in results]
    assert len(results) > 1
    assert not any("country-style-foods" in u for u in urls)
    assert not any("fc-summerhill" in u for u in urls)
    assert urls[-1] == "https://www.gov.uk/government/collections/cac-outcomes-2027"


def test_recognition_case_page_items(govuk_page):
    spider = UpdatedRecognitionOutcomesSpider()
    response = govuk_page("recognition-case.html")
    results = list(spider.parse(response))
    assert len(results) == 3
    kwargs = [r.cb_kwargs if isinstance(r, Request) else r for r in results]
    for k in kwargs:
        assert k["reference"] == "TUR1/1520(2026)"
        assert k["outcome_title"] == "Unite the Union & Natures Grub Limited"
        assert k["outcome_url"] == RECOGNITION_CASE_URL
    assert [k["document_type"] for k in kwargs] == [
        DocumentType.acceptance_decision,
        DocumentType.form_of_ballot_decision,
        DocumentType.recognition_decision,
    ]
    assert ["last_updated" in k for k in kwargs] == [False, False, True]


def test_recognition_document_parse(govuk_page):
    spider = UpdatedRecognitionOutcomesSpider()
    response = govuk_page("rta-application-progress.html")
    results = list(
        spider.parse(
            response,
            reference="X",
            outcome_url="u",
            outcome_title="t",
            document_type=DocumentType.application_received,
        )
    )
    assert len(results) == 1
    assert "received on 23 November 2026" in results[0]["document_content"]
    assert results[0]["document_url"] == response.url
