from pipeline.access import index_name
from pipeline.access.classifier import get_document_type, parse_reference
from pipeline.access.documents import AccessDocumentType


def test_application_progress_is_application_received():
    assert (
        get_document_type("Application Progress")
        is AccessDocumentType.application_received
    )


def test_unknown_title_is_none():
    assert get_document_type("Acceptance Decision") is None


def test_parse_reference():
    assert parse_reference("FTA/01/2026") == "FTA/01/2026"
    assert parse_reference("FTA/ 7/2026") == "FTA/7/2026"
    assert parse_reference(None) is None
    assert parse_reference("TUR1/0123(2024)") is None


def test_index_name():
    assert index_name("access-raw", "1012") == "access-raw-1012"
    assert index_name("access-raw", None) == "access-raw"
