"""ISO dates (GOV.UK list <time datetime>, webapp API keyDates) must not be parsed day-first."""

from datetime import datetime

import httpx
import pytest
from dateutil.tz import gettz
from scrapy.crawler import Crawler
from scrapy.http import HtmlResponse, Request

from pipeline.spider.updated_recognition_outcomes import (
    UpdatedRecognitionOutcomesSpider,
)

LIST_URL = "https://www.gov.uk/government/collections/cac-outcomes-2026"
OUTCOME_PATH = "/government/publications/cac-outcome-union-employer"

LIST_HTML = f"""<html><body>
<h3 id="trade-union-recognition">Trade Union Recognition</h3>
<div></div>
<div><ul><li>
  <div><a href="{OUTCOME_PATH}">CAC Outcome: Union &amp; Employer</a></div>
  <ul><li><time datetime="2026-03-04T10:00:00+00:00">4 March 2026</time></li></ul>
</li></ul></div>
</body></html>"""


def make_spider(recognition_settings: dict) -> UpdatedRecognitionOutcomesSpider:
    crawler = Crawler(
        UpdatedRecognitionOutcomesSpider, {"RECOGNITION": recognition_settings}
    )
    return UpdatedRecognitionOutcomesSpider.from_crawler(crawler)


def ymd(d):
    return (d.year, d.month, d.day)


def test_list_dates_parsed_as_iso():
    spider = make_spider({})
    response = HtmlResponse(
        url=LIST_URL, body=LIST_HTML, encoding="utf-8", request=Request(LIST_URL)
    )
    # Last event 10 March: the 4 March item is older and must not be fetched.
    # Day-first parsing reads it as 3 April and fetches it.
    last_event = datetime(2026, 3, 10, tzinfo=gettz("Europe/London"))
    urls = [
        r.url
        for r in spider.updated_outcomes_from_list(
            response, last_event=last_event, this_year=2026
        )
    ]
    assert urls == ["https://www.gov.uk/government/collections/cac-outcomes-2027"]


def test_force_last_event_parsed_as_iso():
    spider = make_spider({"FORCE_LAST_EVENT": "2026-03-04"})
    assert ymd(spider.force_last_event) == (2026, 3, 4)
    assert spider.force_last_event.utcoffset() is not None


def test_start_date_parsed_as_iso():
    spider = make_spider({"START_DATE": "2014-02-03"})
    assert ymd(spider.start_date) == (2014, 2, 3)


def mock_api(monkeypatch, payload, status=200, exc=None):
    def handler(request):
        if exc is not None:
            raise exc
        return httpx.Response(status, json=payload)

    transport = httpx.MockTransport(handler)
    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda *args, **kwargs: real_client(*args, transport=transport, **kwargs),
    )


async def test_api_last_event_parsed_as_iso(monkeypatch):
    mock_api(monkeypatch, {"outcomes": [{"keyDates": {"lastEvent": "2026-03-04"}}]})
    spider = make_spider({"API_BASE": "http://api.test"})
    assert ymd(await spider.get_last_event()) == (2026, 3, 4)


async def test_api_unterminated_last_event_parsed_as_iso(monkeypatch):
    mock_api(
        monkeypatch,
        {
            "outcomes": [
                {
                    "reference": "TUR1/0001(2026)",
                    "cacUrl": "https://example.com/o",
                    "keyDates": {"lastEvent": "2026-03-04"},
                }
            ]
        },
    )
    spider = make_spider({"API_BASE": "http://api.test"})
    outcomes = [o async for o in spider.get_unterminated_outcomes()]
    assert [ymd(o["lastEvent"]) for o in outcomes] == [(2026, 3, 4)]


API_SETTINGS = {"API_BASE": "http://api.test", "START_DATE": "2014-02-03"}


@pytest.mark.parametrize("status", [400, 404, 500, 503])
async def test_last_event_raises_on_http_error(monkeypatch, status):
    mock_api(monkeypatch, {"error": "x"}, status=status)
    spider = make_spider(API_SETTINGS)
    with pytest.raises(httpx.HTTPStatusError):
        await spider.get_last_event()


async def test_last_event_raises_on_timeout(monkeypatch):
    mock_api(monkeypatch, None, exc=httpx.ReadTimeout("slow"))
    spider = make_spider(API_SETTINGS)
    with pytest.raises(httpx.TimeoutException):
        await spider.get_last_event()


async def test_last_event_raises_on_malformed_payload(monkeypatch):
    mock_api(monkeypatch, {"outcomes": [{"reference": "TUR1/0001(2026)"}]})
    spider = make_spider(API_SETTINGS)
    with pytest.raises(KeyError):
        await spider.get_last_event()


async def test_last_event_uses_start_date_when_no_outcomes(monkeypatch):
    mock_api(monkeypatch, {"outcomes": []})
    spider = make_spider(API_SETTINGS)
    assert ymd(await spider.get_last_event()) == (2014, 2, 3)


@pytest.mark.parametrize("status", [400, 500])
async def test_unterminated_raises_on_http_error(monkeypatch, status):
    mock_api(monkeypatch, {"error": "x"}, status=status)
    spider = make_spider(API_SETTINGS)
    with pytest.raises(httpx.HTTPStatusError):
        [o async for o in spider.get_unterminated_outcomes()]


async def test_unterminated_raises_on_timeout(monkeypatch):
    mock_api(monkeypatch, None, exc=httpx.ReadTimeout("slow"))
    spider = make_spider(API_SETTINGS)
    with pytest.raises(httpx.TimeoutException):
        [o async for o in spider.get_unterminated_outcomes()]


async def test_last_event_raises_on_null_outcomes(monkeypatch):
    mock_api(monkeypatch, {"outcomes": None})
    spider = make_spider(API_SETTINGS)
    with pytest.raises(TypeError):
        await spider.get_last_event()


def capture_api_requests(monkeypatch, payload):
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, json=payload)

    transport = httpx.MockTransport(handler)
    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda *args, **kwargs: real_client(*args, transport=transport, **kwargs),
    )
    return seen


BYPASS_SETTINGS = {**API_SETTINGS, "API_HEADERS": {"x-cac-scraper-key": "s3cret"}}


async def test_last_event_sends_api_headers(monkeypatch):
    # Vercel's firewall challenges the scraper unless it sends the bypass header
    seen = capture_api_requests(monkeypatch, {"outcomes": []})
    await make_spider(BYPASS_SETTINGS).get_last_event()
    assert [r.headers.get("x-cac-scraper-key") for r in seen] == ["s3cret"]


async def test_unterminated_sends_api_headers(monkeypatch):
    seen = capture_api_requests(monkeypatch, {"outcomes": [], "nextPage": None})
    [o async for o in make_spider(BYPASS_SETTINGS).get_unterminated_outcomes()]
    assert seen and all(r.headers.get("x-cac-scraper-key") == "s3cret" for r in seen)


async def test_no_api_headers_by_default(monkeypatch):
    seen = capture_api_requests(monkeypatch, {"outcomes": []})
    await make_spider(API_SETTINGS).get_last_event()
    assert "x-cac-scraper-key" not in seen[0].headers


def test_bypass_headers_from_secret():
    from pipeline.spider.updated_recognition_outcomes import (
        API_BYPASS_HEADER,
        bypass_headers,
    )

    secrets = {"arn:bypass": "s3cret\n"}
    assert bypass_headers("arn:bypass", secrets.__getitem__) == {
        API_BYPASS_HEADER: "s3cret"
    }
    assert bypass_headers(None, secrets.__getitem__) == {}


async def test_calls_recognition_route(monkeypatch):
    seen = capture_api_requests(monkeypatch, {"outcomes": [], "nextPage": None})
    spider = make_spider(API_SETTINGS)
    await spider.get_last_event()
    [o async for o in spider.get_unterminated_outcomes()]
    assert {r.url.path for r in seen} == {"/outcomes/recognition"}
