import re

from .documents import RightOfAccessDocumentType

REFERENCE_PATTERN = r"^Ref:\s*(FTA/\s?\d+/\d{4}).*"

document_titles = {
    "Application Progress": RightOfAccessDocumentType.application_received,
}


def get_document_type(title: str) -> RightOfAccessDocumentType | None:
    return document_titles.get(title)


def parse_reference(raw: str | None) -> str | None:
    if raw is None:
        return None
    match = re.search(r"FTA/\s?\d+/\d{4}", raw)
    return re.sub(r"\s+", "", match.group(0)) if match else None
