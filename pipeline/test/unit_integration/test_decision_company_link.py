from baml_client import types as baml_types
from polyfactory.factories.pydantic_factory import ModelFactory

from pipeline.types.decisions import DecisionAugmented, DecisionRaw

RAW = DecisionRaw(
    id="TUR1/0902(2015):acceptance_decision",
    reference="TUR1/0902(2015)",
    outcome_url="https://example.com/o",
    outcome_title="RMT & Norfolk Green",
    document_type="acceptance_decision",
    document_content="…",
)

EXTRACTED = ModelFactory.create_factory(model=baml_types.AcceptanceDecision).build()


def test_augmenting_keeps_the_company_link():
    # The augmenter writes a partial update, so leaving `company` out of the dump
    # keeps the existing link: scheduled re-scrapes of open outcomes then cost no
    # disambiguation, and can't flip an outcome to another company
    dumped = DecisionAugmented.from_raw(RAW, EXTRACTED).model_dump(by_alias=True)
    assert "company" not in dumped
