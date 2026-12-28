import json
from pathlib import Path

import pytest

from company_disambiguator.records import CompanyRecord, name_key

MAPPING = json.loads(
    (Path(__file__).parents[2] / "index_mappings" / "companies.json").read_text()
)


@pytest.mark.parametrize(
    "a,b",
    [
        ("Workplace Solutions (Engie)", "Workplace Solutions - Engie"),
        ("The British Academy", "british academy"),
        ("Wincanton Ltd", "WINCANTON LIMITED"),
    ],
)
def test_name_key_equates_variants(a, b):
    assert name_key(a) == name_key(b)


def test_every_field_of_a_record_is_in_the_strict_mapping():
    assert MAPPING["dynamic"] == "strict"
    assert set(CompanyRecord.model_fields) == set(MAPPING["properties"])
    sic_fields = MAPPING["properties"]["industrial_classifications"]["properties"]
    assert set(sic_fields) == {"sic_code", "description", "section"}
