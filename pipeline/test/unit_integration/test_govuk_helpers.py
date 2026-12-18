from pipeline.spider.govuk import (
    attachment_links,
    document_content,
    is_outcome_page,
    list_items,
    outcome_last_updated,
    outcome_title,
    reference_match,
)


def test_outcome_title(govuk_page):
    assert (
        outcome_title(govuk_page("rta-case.html"))
        == "Equality for Workers Union & Country Style Foods"
    )


def test_outcome_last_updated(govuk_page):
    assert outcome_last_updated(govuk_page("rta-case.html")).startswith("2026-11-24")


def test_reference_match(govuk_page):
    assert (
        reference_match(govuk_page("rta-case.html"), r"^Ref:\s*(FTA/\s?\d+/\d{4}).*")
        == "FTA/01/2026"
    )


def test_attachment_links(govuk_page):
    links = attachment_links(govuk_page("rta-case.html"))
    assert [title for title, _ in links] == ["Application Progress"]
    assert links[0][1].attrib["href"].endswith("/application-progress")


def test_list_items_right_of_access(govuk_page):
    items = list_items(govuk_page("cac-outcomes-2026.html"), "right-of-access")
    assert len(items) == 21
    assert items[0][0].endswith(
        "/cac-outcome-equality-for-workers-union-country-style-foods"
    )
    assert items[0][0].startswith("https://www.gov.uk/")
    assert all(date.startswith("2026-") for _, date in items)


def test_list_items_missing_section(govuk_page):
    assert list_items(govuk_page("cac-outcomes-2025.html"), "right-of-access") == []


def test_document_content(govuk_page):
    content = document_content(govuk_page("rta-application-progress.html"))
    assert "received on 23 November 2026" in content


def test_is_outcome_page():
    base = "https://www.gov.uk/government/publications/cac-outcome-unison-x"
    assert is_outcome_page(base)
    assert not is_outcome_page(base + "/application-progress")
