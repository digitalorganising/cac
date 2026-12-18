from pipeline.right_of_access.augmentation import (
    extract_received_date,
    get_extracted_data,
)
from pipeline.right_of_access.documents import RightOfAccessDocumentType
from pipeline.right_of_access.types import (
    RightOfAccessDecisionAugmentedDateOnly,
    RightOfAccessDecisionRaw,
    augmented_from_raw,
    right_of_access_decision_augmented_mapping,
)
from pipeline.types.decisions import DateOnly

RECEIVED = RightOfAccessDocumentType.application_received


def test_received_date_from_application_progress():
    assert (
        extract_received_date(
            "This application was received on 23 November 2026, and no decisions have yet been issued."
        )
        == "2026-11-23"
    )


def test_received_date_with_later_dates():
    assert (
        extract_received_date(
            "This application was received on 3 December 2026. A decision was issued on 10 January 2027."
        )
        == "2026-12-03"
    )


def test_received_date_day_month_order():
    assert (
        extract_received_date("This application was received on 4 March 2026.")
        == "2026-03-04"
    )


def test_received_date_missing():
    assert extract_received_date("No dates here") is None
    assert extract_received_date(None) is None


def test_get_extracted_data_application_received():
    content = "This application was received on 23 November 2026."
    assert get_extracted_data(RECEIVED, content) == DateOnly(decision_date="2026-11-23")


def test_augment_without_date():
    raw = RightOfAccessDecisionRaw(
        id="FTA/01/2026:application_received",
        reference="FTA/01/2026",
        outcome_url="https://example.com/o",
        outcome_title="Union & Employer",
        document_type=RECEIVED,
        document_content="nothing",
    )
    augmented = augmented_from_raw(raw, get_extracted_data(RECEIVED, "nothing"))
    assert augmented.extracted_data is None
    assert augmented.model_dump(by_alias=True)["extracted_data"] is None


def test_augmented_mapping_covers_model_fields():
    assert set(right_of_access_decision_augmented_mapping) == set(
        RightOfAccessDecisionAugmentedDateOnly.model_fields
    )


def test_received_date_not_invented_from_reference():
    assert (
        extract_received_date(
            "The CAC received an application under reference FTA/01/2026 from Unite."
        )
        is None
    )
    assert extract_received_date("Case FTA/01/2026 progress. Hearing 12.") is None


def test_received_date_invalid_date_is_none():
    assert (
        extract_received_date("This application was received on 31 February 2026.")
        is None
    )


def test_received_date_ordinal_day():
    assert (
        extract_received_date("This application was received on 1st February 2026.")
        == "2026-02-01"
    )


def test_received_date_falls_back_to_first_full_date():
    assert (
        extract_received_date("Application dated 5 Jan 2026; decision 9 March 2026.")
        == "2026-01-05"
    )
