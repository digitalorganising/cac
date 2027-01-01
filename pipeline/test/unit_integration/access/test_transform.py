import json
from pathlib import Path

from pipeline.access.transform import transform_for_index
from pipeline.access.types import AccessOutcome

MAPPING = json.loads(
    (Path(__file__).parents[3] / "index_mappings" / "access_indexed.json").read_text()
)
URL = "https://www.gov.uk/government/publications/cac-outcome-unison-caremark-hull"


def outcome(extracted_data):
    return AccessOutcome.model_validate(
        {
            "id": "FTA/01/2026",
            "last_updated": "2026-11-24T07:01:30+00:00",
            "outcome_url": URL,
            "outcome_title": "UNISON & Caremark (Hull, East Riding, York and Selby)",
            "documents": {"application_received": "received on 23 November 2026"},
            "document_urls": {"application_received": URL + "/application-progress"},
            "extracted_data": extracted_data,
        }
    )


RECEIVED = {"application_received": {"decision_date": "2026-11-23"}}


def test_transform_display():
    display = transform_for_index(outcome(RECEIVED))["display"]
    assert display["parties"] == {
        "unions": ["UNISON"],
        "employer": {
            "id": None,
            "name": "Caremark (Hull, East Riding, York and Selby)",
        },
    }
    assert display["keyDates"] == {
        "applicationReceived": "2026-11-23",
        "lastEvent": "2026-11-23",
    }
    assert display["events"][0]["type"]["value"] == "application_received"
    assert display["reference"] == "FTA/01/2026"
    assert display["cacUrl"] == URL


def test_transform_filter_and_facet():
    doc = transform_for_index(outcome(RECEIVED))
    assert doc["id"] == "FTA/01/2026"
    assert doc["filter"]["events.type"] == ["application_received"]
    assert doc["filter"]["events.date"] == ["2026-11-23"]
    assert doc["filter"]["keyDates.applicationReceived"] == "2026-11-23"
    assert doc["filter"]["keyDates.lastEvent"] == "2026-11-23"
    assert doc["facet"]["parties.unions"] == ['"UNISON"']
    assert doc["facet"]["events.type"] == [
        '{"value":"application_received","label":"Application received"}'
    ]


def test_transform_without_received_date():
    doc = transform_for_index(outcome({"application_received": None}))
    assert doc["display"]["events"] == []
    assert doc["display"]["keyDates"]["applicationReceived"] is None
    assert doc["display"]["keyDates"]["lastEvent"] is None
    assert doc["filter"]["events.type"] == []


def has_path(properties: dict, dotted: str) -> bool:
    if dotted in properties:
        return True
    head, _, rest = dotted.partition(".")
    return (
        bool(rest)
        and head in properties
        and has_path(properties[head].get("properties", {}), rest)
    )


def test_transform_matches_mapping():
    doc = transform_for_index(outcome(RECEIVED))
    props = MAPPING["properties"]
    assert MAPPING["dynamic"] == "strict"
    assert set(doc) <= set(props)
    for section in ("filter", "facet", "documents"):
        for key in doc[section]:
            assert has_path(props[section]["properties"], key), f"{section}.{key}"
