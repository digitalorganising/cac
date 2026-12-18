from pipeline.right_of_access import index_name
from pipeline.right_of_access.classifier import get_document_type, parse_reference
from pipeline.right_of_access.documents import RightOfAccessDocumentType


def test_application_progress_is_application_received():
    assert (
        get_document_type("Application Progress")
        is RightOfAccessDocumentType.application_received
    )


def test_unknown_title_is_none():
    assert get_document_type("Acceptance Decision") is None


def test_parse_reference():
    assert parse_reference("FTA/01/2026") == "FTA/01/2026"
    assert parse_reference("FTA/ 7/2026") == "FTA/7/2026"
    assert parse_reference(None) is None
    assert parse_reference("TUR1/0123(2024)") is None


def test_index_name():
    assert index_name("right-of-access-raw", "1012") == "right-of-access-raw-1012"
    assert index_name("right-of-access-raw", None) == "right-of-access-raw"
