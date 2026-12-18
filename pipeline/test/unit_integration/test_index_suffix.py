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
        ("outcomes-raw-1012", "1012"),
        ("outcomes-augmented-abc", "abc"),
        ("outcomes-raw", None),
        ("right-of-access-raw-1012", "1012"),
        ("right-of-access-indexed", None),
        ("application-withdrawals", None),
        ("disambiguated-companies", None),
    ],
)
def test_get_index_suffix_cases(index_name, suffix):
    assert get_index_suffix(index_name) == suffix


def test_destination_index_right_of_access():
    assert (
        destination_index(
            source_index="right-of-access-raw-1012",
            dest_namespace="right-of-access-augmented",
        )
        == "right-of-access-augmented-1012"
    )
    assert (
        destination_index(
            source_index="right-of-access-raw",
            dest_namespace="right-of-access-augmented",
        )
        == "right-of-access-augmented"
    )


def test_destination_index_unsuffixed_recognition():
    # Previously the bare name gave suffix "raw" (outcomes-augmented-raw)
    assert (
        destination_index(
            source_index="outcomes-raw", dest_namespace="outcomes-augmented"
        )
        == "outcomes-augmented"
    )
