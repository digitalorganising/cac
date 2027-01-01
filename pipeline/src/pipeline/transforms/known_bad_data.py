from datetime import datetime, timezone

from ..types.documents import DocumentType


def fix_extracted_data(outcome):
    match outcome.id:
        case "TUR1/1006(2017)":
            data = outcome.extracted_data[DocumentType.recognition_decision]
            # Ballot dates have the wrong year
            data.ballot.start_ballot_period = data.ballot.start_ballot_period.replace(
                "2017", "2018"
            )
            data.ballot.end_ballot_period = data.ballot.end_ballot_period.replace(
                "2017", "2018"
            )
            outcome.extracted_data[DocumentType.recognition_decision] = data
            return outcome
        case "TUR1/0887(2014)":
            # Withdrawn at some point after the validity decision, but the public "last
            # updated" date is before it
            outcome.last_updated = datetime(2014, 12, 15, tzinfo=timezone.utc)
            return outcome
        case "TUR1/1198(2020)":
            # Public "last updated" date is wrong
            outcome.last_updated = datetime(2020, 9, 16, tzinfo=timezone.utc)
            return outcome
        case "TUR1/1184(2020)":
            # Public "last updated" date is wrong
            outcome.last_updated = datetime(2020, 10, 21, tzinfo=timezone.utc)
            return outcome
        case "TUR1/1548(2026)":
            # The withdrawal was first published as a case closure, and the public "last
            # updated" date is before it
            outcome.extracted_data.pop(DocumentType.case_closure, None)
            outcome.last_updated = datetime(2026, 10, 2, tzinfo=timezone.utc)
            return outcome
        case _:
            return outcome


def override_reference(outcome_reference):
    match outcome_reference:
        case "TUR1/913(2014)":
            return "TUR1/0913(2015)"
        case "https://www.gov.uk/government/publications/cac-outcome-bectu-institute-of-contemporary-arts":
            return "TUR1/0924(2015)"
        case "https://www.gov.uk/government/publications/cac-outcome-gmb-green-team-services-limited":
            return "TUR1/0920(2015)"
        case "https://www.gov.uk/government/publications/cac-outcome-prospect-exeter-airport":
            return "TUR1/1058(2018)"
        case "https://www.gov.uk/government/publications/cac-outcome-unison-deepdene-care":
            return "TUR1/0911(2015)"
        case "https://www.gov.uk/government/publications/cac-outcome-unite-the-union-precision-polymer-engineering":
            return "TUR1/0969(2016)"
        case "https://www.gov.uk/government/publications/cac-outcome-urtu-utl-consumer-solutions":
            return "TUR1/0926(2015)"
        case _:
            return outcome_reference
