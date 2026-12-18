export const eventTypes = [
  "application_received",
  "application_p35_valid",
  "application_p35_invalid",
  "application_withdrawn",
  "application_accepted",
  "application_rejected",
  "bargaining_unit_appropriate",
  "bargaining_unit_inappropriate",
  "ballot_requirement_decided",
  "ballot_not_required",
  "ballot_form_postal",
  "ballot_form_workplace",
  "ballot_form_combination",
  "ballot_held",
  "unfair_practice_upheld",
  "unfair_practice_not_upheld",
  "access_arrangement",
  "union_recognized",
  "union_not_recognized",
  "method_decision",
  "method_agreed",
  "case_closed",
] as const;

export type EventType = (typeof eventTypes)[number];

/** A machine value with its human-readable label, as indexed by the pipeline. */
export type LabelledValue<T extends string> = {
  value: T;
  label: string;
};

/** A timeline event; shared by every case type. */
export type CaseEvent<T extends EventType = EventType> = {
  type: LabelledValue<T>;
  date: string;
  description?: string;
  sourceDocumentUrl?: string;
};

export type OutcomeEvent = CaseEvent<EventType>;

export const outcomeStates = [
  "withdrawn",
  "pending_application_decision",
  "application_rejected",
  "pending_recognition_decision",
  "balloting",
  "recognized",
  "not_recognized",
  "method_agreed",
  "closed",
] as const;

export type OutcomeState = LabelledValue<(typeof outcomeStates)[number]>;

export type Parties = {
  unions: string[];
  employer: string;
};

type OutcomeBargainingUnit = {
  size?: number;
  membership?: number;
  description?: string;
  petitionSignatures?: number;
  locations?: string[];
};

export type BallotStats = {
  n: number;
  percentVotes: number;
  percentBU: number;
};

export type OutcomeBallot = {
  turnoutPercent: number;
  eligible: number;
  inFavor: BallotStats;
  against: BallotStats;
  spoiled: BallotStats;
};

export type OutcomeKeyDates = {
  applicationReceived: string;
  lastEvent: string;
  outcomeConcluded?: string;
  methodAgreed?: string;
};

export type OutcomeDuration = {
  value: number;
  relation: "eq" | "gte";
};

export const companySubtypes = [
  "LocalAuthority",
  "GovernmentDepartment",
  "ArmsLengthBody",
  "University",
  "IndependentSchool",
  "Charity",
  "Other",
  "Unknown",
] as const;

export type CompanySubtype = (typeof companySubtypes)[number];

export type OutcomeCompanySic = {
  code: string;
  description: string;
  section: string;
};

export type OutcomeCompany = {
  type: "identified" | "unidentified";
  name: string;
  number?: string;
  subtype?: CompanySubtype;
  sics: OutcomeCompanySic[];
};

export type Outcome = {
  title: string;
  reference: string;
  cacUrl: string;
  lastUpdated: string;
  state: OutcomeState;
  parties: Parties;
  bargainingUnit?: OutcomeBargainingUnit;
  ballot?: OutcomeBallot;
  events: OutcomeEvent[];
  keyDates: OutcomeKeyDates;
  durations: {
    overall: OutcomeDuration;
    acceptance: OutcomeDuration;
  };
  company?: OutcomeCompany;
};

/**
 * Access cases (references like FTA/01/2026). Must match `display` from the
 * pipeline's access/transform.py. Event types are a subset of `eventTypes`,
 * so they share the recognition timeline icons and colours.
 */
export const accessEventTypes = [
  "application_received",
] as const satisfies readonly EventType[];

export type AccessEventType = (typeof accessEventTypes)[number];

/**
 * Access cases have no state machine yet: its status is derived in the webapp from the
 * events (`getAccessState`). Values reuse recognition state names, so they share
 * badge colours.
 */
export const accessStates = ["pending_application_decision"] as const;

export type AccessState = LabelledValue<(typeof accessStates)[number]>;

export type AccessCase = {
  title: string;
  reference: string;
  cacUrl: string;
  lastUpdated: string;
  parties: Parties;
  events: CaseEvent<AccessEventType>[];
  keyDates: {
    applicationReceived: string | null;
  };
};
