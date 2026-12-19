import os

import pytest

# lambdas builds an OpenSearch client at import time
os.environ.setdefault("OPENSEARCH_ENDPOINT", "http://localhost:9200")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")
os.environ.setdefault("AWS_ACCESS_KEY_ID", "test")
os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "test")

from lambdas import destination_index, get_index_suffix  # noqa: E402


@pytest.mark.parametrize(
    "index_name,suffix",
    [
        ("recognition-raw-1012", "1012"),
        ("recognition-augmented-abc", "abc"),
        ("recognition-raw", None),
        ("outcomes-raw-1012", None),  # old names are no longer pipeline indices
        ("access-raw-1012", "1012"),
        ("access-indexed", None),
        ("recognition-withdrawals", None),
        ("disambiguated-companies", None),
    ],
)
def test_get_index_suffix_cases(index_name, suffix):
    assert get_index_suffix(index_name) == suffix


def test_destination_index_access():
    assert (
        destination_index(
            source_index="access-raw-1012",
            dest_namespace="access-augmented",
        )
        == "access-augmented-1012"
    )
    assert (
        destination_index(
            source_index="access-raw",
            dest_namespace="access-augmented",
        )
        == "access-augmented"
    )


def test_destination_index_unsuffixed_recognition():
    # Previously the bare name gave suffix "raw" (recognition-augmented-raw)
    assert (
        destination_index(
            source_index="recognition-raw", dest_namespace="recognition-augmented"
        )
        == "recognition-augmented"
    )
    assert (
        destination_index(
            source_index="recognition-raw-1012", dest_namespace="recognition-augmented"
        )
        == "recognition-augmented-1012"
    )


@pytest.mark.parametrize(
    "source_index", ["outcomes-raw-1012", "application-withdrawals", "typo-raw-1012"]
)
def test_destination_index_rejects_unknown_source(source_index):
    with pytest.raises(ValueError, match=source_index):
        destination_index(
            source_index=source_index, dest_namespace="recognition-augmented"
        )
