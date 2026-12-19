import httpx
from typing import Callable, Optional
from datetime import datetime
from scrapy import Request

from .. import london_iso_date
from ..transforms.events_machine import unterminated_states, terminal_states
from .recognition_outcome_spider import RecognitionOutcomeSpider
from . import govuk


# Vercel's firewall has a Bypass rule for requests carrying this header with the
# secret's value (terraform/vercel.tf); without it, Bot Protection challenges the
# scraper with a 429
API_BYPASS_HEADER = "x-cac-scraper-key"

# Recognition outcomes only: the bare /outcomes route serves both kinds and rejects
# recognition-only params (state, events.date.from, sort=lastEvent-desc)
RECOGNITION_OUTCOMES_PATH = "/outcomes/recognition"


def bypass_headers(
    secret_id: Optional[str], get_secret: Callable[[str], str]
) -> dict[str, str]:
    if not secret_id:
        return {}
    return {API_BYPASS_HEADER: get_secret(secret_id).strip()}


class UpdatedRecognitionOutcomesSpider(RecognitionOutcomeSpider):
    name = "recognition-outcomes"

    @property
    def recognition_settings(self):
        return self.settings.get("RECOGNITION", {})

    @property
    def api_base(self):
        return self.recognition_settings.get("API_BASE")

    @property
    def api_headers(self) -> dict:
        # e.g. the Vercel firewall bypass header; empty locally
        return self.recognition_settings.get("API_HEADERS") or {}

    @property
    def start_date(self):
        str_date = self.recognition_settings.get("START_DATE")
        return london_iso_date(str_date) if str_date else None

    @property
    def unterminated_recognition_outcomes_age_limit(self):
        return self.recognition_settings.get(
            "UNTERMINATED_RECOGNITION_OUTCOMES_AGE_LIMIT"
        )

    @property
    def force_last_event(self):
        str_date = self.recognition_settings.get("FORCE_LAST_EVENT")
        return london_iso_date(str_date) if str_date else None

    async def get_last_event(self):
        if self.force_last_event:
            return self.force_last_event
        # API errors propagate: falling back to start_date would re-scrape everything
        async with httpx.AsyncClient(timeout=10, headers=self.api_headers) as client:
            params = {
                "state": ",".join([t.value for t in terminal_states]),
                "sort": "lastEvent-desc",
            }
            response = await client.get(
                f"{self.api_base}{RECOGNITION_OUTCOMES_PATH}", params=params
            )
            response.raise_for_status()
            outcomes = response.json()["outcomes"]
            if not isinstance(outcomes, list):
                raise TypeError(f"API returned non-list outcomes: {outcomes!r}")
            if outcomes == []:  # nothing indexed yet
                return self.start_date
            return london_iso_date(outcomes[0]["keyDates"]["lastEvent"])

    async def get_unterminated_outcomes(self):
        async with httpx.AsyncClient(timeout=10, headers=self.api_headers) as client:

            async def get_outcomes(url: str, params: Optional[dict] = None):
                response = await client.get(url, params=params)
                response.raise_for_status()
                data = response.json()
                for outcome in data["outcomes"]:
                    yield {
                        "reference": outcome["reference"],
                        "cacUrl": outcome["cacUrl"],
                        "lastEvent": london_iso_date(outcome["keyDates"]["lastEvent"]),
                    }
                if data.get("nextPage"):
                    async for outcome in get_outcomes(data["nextPage"]):
                        yield outcome

            params = {"state": ",".join([t.value for t in unterminated_states])}
            if self.unterminated_recognition_outcomes_age_limit:
                params["events.date.from"] = (
                    datetime.now() - self.unterminated_recognition_outcomes_age_limit
                ).strftime("%Y-%m-%d")
            async for outcome in get_outcomes(
                f"{self.api_base}{RECOGNITION_OUTCOMES_PATH}", params
            ):
                yield outcome

    def request_year_list(self, year: int, last_event: datetime):
        return Request(
            url=(self.list_url_prefix + str(year)),
            cb_kwargs={"last_event": last_event, "this_year": year},
            callback=self.updated_outcomes_from_list,
        )

    # Scrapy logs and swallows exceptions raised in start(); keep the first one so
    # the caller can re-raise it after the crawl (see lambdas.recognition_scraper)
    start_error: Optional[BaseException] = None

    async def start(self):
        try:
            last_event = await self.get_last_event()
            n_unterminated_outcomes = 0
            async for outcome in self.get_unterminated_outcomes():
                yield Request(url=outcome["cacUrl"])
                n_unterminated_outcomes += 1
        except Exception as e:
            self.start_error = e
            raise
        self.logger.info(
            "Checking for updates in "
            f"{n_unterminated_outcomes} unterminated recognition outcomes"
        )

        self.logger.info(
            f"Looking for recognition outcomes with events since {last_event}"
        )
        yield self.request_year_list(last_event.year, last_event)

    def updated_outcomes_from_list(self, response, last_event, this_year):
        for outcome_url, list_date in govuk.list_items(
            response, "trade-union-recognition"
        ):
            outcome_last_updated = london_iso_date(list_date)
            if outcome_last_updated >= last_event:
                yield Request(url=outcome_url)

        maybe_next_year = this_year + 1
        yield self.request_year_list(maybe_next_year, last_event)
