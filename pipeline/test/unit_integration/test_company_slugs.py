import pytest

from company_disambiguator.records import slugify


@pytest.mark.parametrize(
    "name,slug",
    [
        ("RAIMES, CLARK & COMPANY, LIMITED", "raimes-clark-and-company"),
        ("GO WEST TRAVEL LIMITED", "go-west-travel"),
        ("LONDON & SOUTH EASTERN RAILWAY LIMITED", "london-and-south-eastern-railway"),
        ("The Great Schools Trust", "great-schools-trust"),
        ("GLAXO OPERATIONS UK LTD", "glaxo-operations-uk"),
        ("MEARS GROUP PLC", "mears-group"),
        ("INTO UNIVERSITY OF EXETER LLP", "into-university-of-exeter"),
        ("STM GROUP (UK) LIMITED", "stm-group-uk"),
        ("BISHOP'S STORTFORD COLLEGE", "bishops-stortford-college"),
        ("Müller UK & Ireland Group LLP", "muller-uk-and-ireland-group"),
        ("Workplace Solutions - Engie", "workplace-solutions-engie"),
        ("Łódź Straße Ltd", "lodz-strasse"),
    ],
)
def test_slugify(name, slug):
    assert slugify(name) == slug


def test_slugify_keeps_legal_words_inside_the_name():
    assert slugify("Limited Edition Ltd") == "limited-edition"


def test_slugify_rejects_a_name_with_nothing_left():
    with pytest.raises(ValueError):
        slugify("Limited")
