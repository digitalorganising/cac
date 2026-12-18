import copy

from pipeline.right_of_access.documents import RightOfAccessDocumentType
from pipeline.right_of_access.merge import merge_decisions

DECISION = {
    "id": "FTA/01/2026:application_received",
    "reference": "FTA/01/2026",
    "outcome_url": "https://example.com/o",
    "outcome_title": "UNISON & Example Care Ltd",
    "document_type": "application_received",
    "last_updated": "2026-11-24T07:01:30+00:00",
    "document_content": "This application was received on 23 November 2026",
    "document_url": "https://example.com/o/application-progress",
    "extracted_data": {"decision_date": "2026-11-23"},
}

RECEIVED = RightOfAccessDocumentType.application_received


def test_merge_single_decision():
    outcome = merge_decisions([DECISION])
    assert outcome.id == "FTA/01/2026"
    assert outcome.documents == {RECEIVED: DECISION["document_content"]}
    assert outcome.document_urls == {RECEIVED: DECISION["document_url"]}
    assert outcome.extracted_data[RECEIVED].decision_date == "2026-11-23"
    assert outcome.last_updated.year == 2026


def test_merge_without_last_updated():
    decision = {k: v for k, v in DECISION.items() if k != "last_updated"}
    assert merge_decisions([decision]) is None


def test_merge_no_hits():
    assert merge_decisions([]) is None


def test_merge_does_not_mutate_input():
    decision = copy.deepcopy(DECISION)
    merge_decisions([decision])
    assert decision == DECISION
