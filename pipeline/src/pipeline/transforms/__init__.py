import json
import re
from company_disambiguator.records import CompanyRecord, name_key

from .events import EventsBuilder, events_from_outcome
from .model import EventType, OutcomeState
from .known_bad_data import override_reference
from ..types.recognition_outcome import RecognitionOutcome
from ..types.documents import DocumentType


def normalize_reference(raw_reference):
    reference = override_reference(raw_reference)
    # Extract the number after TUR1/ and everything after it
    match = re.search(r"TUR1\/\s?(\d+)(.+)", reference)
    if match:
        ref_no = match.group(1)
        suffix = match.group(2)
        # Zero-pad to 4 digits if less than 4 digits
        padded_ref_no = ref_no.zfill(4)
        # Reconstruct the reference with the zero-padded number
        return f"TUR1/{padded_ref_no}{suffix}"
    return reference


def get_parties(outcome_title: str):
    title = re.sub(r"\s+\(\d+\)$", "", outcome_title)  # Remove any trailing ordinal
    union, employer = re.split(r"\s+(?:&|and)\s+", title, maxsplit=1)
    return {"unions": union.split(", "), "employer": employer}


def get_bargaining_unit(outcome: RecognitionOutcome):
    data = outcome.extracted_data
    if DocumentType.acceptance_decision not in data:
        return None

    ad = data[DocumentType.acceptance_decision]
    abu = ad.bargaining_unit

    result = {
        "size": abu.size if abu.size_considered else None,
        "membership": (
            abu.membership
            if abu.membership is not None
            else abu.claimed_membership
            if abu.claimed_membership is not None
            else None
        ),
        "description": abu.description,
        "petitionSignatures": ad.petition_signatures,
        "locations": abu.locations,
    }

    vd = data.get(DocumentType.validity_decision)
    if vd is None:
        return result

    nbu = getattr(vd, "new_bargaining_unit", None)
    if nbu is None:
        return result

    desc = nbu.description
    if desc is not None and str(desc).strip() != "":
        result["description"] = desc.strip()

    if nbu.size_considered and nbu.size is not None:
        result["size"] = nbu.size

    if nbu.membership is not None or nbu.claimed_membership is not None:
        result["membership"] = (
            nbu.membership
            if nbu.membership is not None
            else nbu.claimed_membership
            if nbu.claimed_membership is not None
            else None
        )

    if nbu.locations is not None:
        result["locations"] = nbu.locations

    return result


def get_key_dates(events: EventsBuilder):
    application_received = events.get_event(EventType.ApplicationReceived)
    concluded = None
    method_agreed = None
    state = events.labelled_state()
    if state in [
        OutcomeState.Withdrawn,
        OutcomeState.Recognized,
        OutcomeState.NotRecognized,
        OutcomeState.ApplicationRejected,
        OutcomeState.Closed,
    ]:
        last_event = events.event_list[-1]
        concluded = last_event.date
    elif state == OutcomeState.MethodAgreed:
        recognition = events.get_event(EventType.UnionRecognized)
        concluded = recognition.date
        method_agreed = events.event_list[-1].date

    acceptance_decision = events.get_event(EventType.ApplicationAccepted)
    rejection_decision = events.get_event(EventType.ApplicationRejected)

    if acceptance_decision:
        acceptance_decided = acceptance_decision.date
    elif rejection_decision:
        acceptance_decided = rejection_decision.date
    else:
        acceptance_decided = None

    last_event = events.event_list[-1].date

    return {
        "applicationReceived": application_received.date,
        "acceptanceDecided": acceptance_decided,
        "outcomeConcluded": concluded,
        "methodAgreed": method_agreed,
        "lastEvent": last_event,
    }


def get_ballot_result(outcome: RecognitionOutcome):
    d = outcome.extracted_data.get(DocumentType.recognition_decision, None)
    if d:
        if d.ballot:
            votes = (
                d.ballot.votes_in_favor
                + d.ballot.votes_against
                + d.ballot.spoiled_ballots
            )
            return {
                "turnoutPercent": 100 * votes / d.ballot.eligible_workers,
                "eligible": d.ballot.eligible_workers,
                "inFavor": {
                    "n": d.ballot.votes_in_favor,
                    "percentVotes": 100 * d.ballot.votes_in_favor / votes,
                    "percentBU": 100
                    * d.ballot.votes_in_favor
                    / d.ballot.eligible_workers,
                },
                "against": {
                    "n": d.ballot.votes_against,
                    "percentVotes": 100 * d.ballot.votes_against / votes,
                    "percentBU": 100
                    * d.ballot.votes_against
                    / d.ballot.eligible_workers,
                },
                "spoiled": {
                    "n": d.ballot.spoiled_ballots,
                    "percentVotes": 100 * d.ballot.spoiled_ballots / votes,
                    "percentBU": 100
                    * d.ballot.spoiled_ballots
                    / d.ballot.eligible_workers,
                },
            }

    return None


def get_durations(key_dates, outcome: RecognitionOutcome):
    application_received = key_dates["applicationReceived"]
    outcome_concluded = key_dates["outcomeConcluded"]
    acceptance_decided = key_dates["acceptanceDecided"]

    if outcome_concluded:
        overall = {
            "value": (outcome_concluded - application_received).total_seconds(),
            "relation": "eq",
        }
    else:
        overall = {
            "value": (
                outcome.last_updated.date() - application_received
            ).total_seconds(),
            "relation": "gte",
        }

    if acceptance_decided:
        acceptance = {
            "value": (acceptance_decided - application_received).total_seconds(),
            "relation": "eq",
        }
    else:
        acceptance = overall

    return {
        "overall": overall,
        "acceptance": acceptance,
    }


def get_employer(employer_name: str, company: CompanyRecord | None):
    """display.parties.employer: named as in this outcome's title, with its company
    record. Only an identified employer has an id: the webapp filters others by name."""
    # Every key, null where it doesn't apply: the indexer's partial updates would
    # otherwise keep a key from a previous company
    if company is None:
        return {
            "id": None,
            "name": employer_name,
            "type": None,
            "number": None,
            "registeredName": None,
            "subtype": None,
            "sics": [],
        }
    identified = company.type == "identified"
    differs = identified and name_key(employer_name) != name_key(
        company.registered_name
    )
    return {
        "id": company.id if identified else None,
        "name": employer_name,
        "type": company.type,
        "number": company.companies_house_number,
        # A trading or former name, not just "Ltd" written as "LIMITED"
        "registeredName": company.registered_name if differs else None,
        "subtype": company.subtype,
        "sics": [
            {
                "code": sic.sic_code,
                "description": sic.description,
                "section": sic.section,
            }
            for sic in company.industrial_classifications
        ],
    }


def get_employer_type_filter_value(employer: dict):
    if employer["type"] == "identified":
        return "identified"
    return employer["subtype"]


def flatten_facets(facets):
    def flatten(obj):
        if obj is None:
            return None
        return json.dumps(obj, separators=(",", ":"))

    flat = {}
    for k, v in facets.items():
        if isinstance(v, list):
            flat[k] = [flatten(i) for i in v]
        else:
            flat[k] = flatten(v)

    return flat


def transform_for_index(outcome: RecognitionOutcome):
    parties = get_parties(outcome.outcome_title)
    events = events_from_outcome(outcome)
    key_dates = get_key_dates(events)
    bu = get_bargaining_unit(outcome)
    ballot = get_ballot_result(outcome)
    state = events.labelled_state()
    events_json = events.dump_events()
    durations = get_durations(key_dates, outcome)
    json_state = {"value": state.value, "label": state.label}
    employer = get_employer(parties["employer"], outcome.company)
    employer_type = get_employer_type_filter_value(employer)
    sic_sections = list(dict.fromkeys(sic["section"] for sic in employer["sics"]))

    return {
        "id": outcome.id,
        "documents": outcome.documents,
        "display": {
            "title": outcome.outcome_title,
            "reference": outcome.id,
            "cacUrl": outcome.outcome_url,
            "lastUpdated": outcome.last_updated,
            "state": json_state,
            "parties": {"unions": parties["unions"], "employer": employer},
            "bargainingUnit": bu,
            "ballot": ballot,
            "events": events_json,
            "keyDates": key_dates,
            "durations": durations,
        },
        "filter": {
            "lastUpdated": outcome.last_updated,
            "reference": outcome.id,
            "state": state.value,
            "parties.unions": parties["unions"],
            "parties.employer.id": employer["id"],
            "parties.employer.name": employer["name"],
            "parties.employer.type": employer_type,
            "parties.employer.sics.section": sic_sections,
            "parties.employer.sics.code": [sic["code"] for sic in employer["sics"]],
            "bargainingUnit.size": bu["size"] if bu else None,
            "events.type": [e["type"]["value"] for e in events_json],
            "events.date": [e["date"] for e in events_json],
            "keyDates.applicationReceived": key_dates["applicationReceived"],
            "keyDates.outcomeConcluded": key_dates["outcomeConcluded"],
            "keyDates.lastEvent": key_dates["lastEvent"],
            "durations.overall.value": durations["overall"]["value"],
            "durations.overall.relation": durations["overall"]["relation"],
            "durations.acceptance.value": durations["acceptance"]["value"],
            "durations.acceptance.relation": durations["acceptance"]["relation"],
            "ballot.turnoutPercent": ballot["turnoutPercent"] if ballot else None,
            "ballot.eligible": ballot["eligible"] if ballot else None,
            "ballot.inFavor.n": (
                ballot["inFavor"]["n"] if ballot and ballot.get("inFavor") else None
            ),
            "ballot.inFavor.percentVotes": (
                ballot["inFavor"]["percentVotes"]
                if ballot and ballot.get("inFavor")
                else None
            ),
            "ballot.inFavor.percentBU": (
                ballot["inFavor"]["percentBU"]
                if ballot and ballot.get("inFavor")
                else None
            ),
            "ballot.against.n": (
                ballot["against"]["n"] if ballot and ballot.get("against") else None
            ),
            "ballot.against.percentVotes": (
                ballot["against"]["percentVotes"]
                if ballot and ballot.get("against")
                else None
            ),
            "ballot.against.percentBU": (
                ballot["against"]["percentBU"]
                if ballot and ballot.get("against")
                else None
            ),
            "ballot.spoiled.n": (
                ballot["spoiled"]["n"] if ballot and ballot.get("spoiled") else None
            ),
            "ballot.spoiled.percentVotes": (
                ballot["spoiled"]["percentVotes"]
                if ballot and ballot.get("spoiled")
                else None
            ),
            "ballot.spoiled.percentBU": (
                ballot["spoiled"]["percentBU"]
                if ballot and ballot.get("spoiled")
                else None
            ),
        },
        "facet": flatten_facets(
            {
                "state": json_state,
                "parties.unions": parties["unions"],
                "events.type": [e["type"] for e in events_json],
                # Names applied id filters (with the most common title name)
                "parties.employer.id": (
                    {"value": employer["id"], "label": employer["name"]}
                    if employer["id"]
                    else None
                ),
                "parties.employer.type": employer_type,
                "parties.employer.sics.section": sic_sections,
                "parties.employer.sics.code": [
                    {"value": sic["code"], "label": sic["description"]}
                    for sic in employer["sics"]
                ],
            }
        )
        | {"bargainingUnit.size": bu["size"] if bu else None},
    }
