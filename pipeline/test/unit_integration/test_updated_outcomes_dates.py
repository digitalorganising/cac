"""ISO dates (GOV.UK list <time datetime>, webapp API keyDates) must not be parsed day-first."""

from datetime import datetime

import httpx
from dateutil.tz import gettz
from scrapy.crawler import Crawler
from scrapy.http import HtmlResponse, Request

from pipeline.spider.updated_outcomes import UpdatedOutcomesSpider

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


def make_spider(outcomes_settings: dict) -> UpdatedOutcomesSpider:
    crawler = Crawler(UpdatedOutcomesSpider, {"OUTCOMES": outcomes_settings})
    return UpdatedOutcomesSpider.from_crawler(crawler)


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


def mock_api(monkeypatch, payload):
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json=payload))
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
