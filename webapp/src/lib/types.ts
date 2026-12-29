export const recognitionEventTypes = [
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

export type RecognitionEventType = (typeof recognitionEventTypes)[number];

/** A machine value with its human-readable label, as indexed by the pipeline. */
export type LabelledValue<T extends string> = {
  value: T;
  label: string;
};

/** A timeline event; shared by both kinds of outcome. */
export type OutcomeEvent<
  T extends RecognitionEventType = RecognitionEventType,
> = {
  type: LabelledValue<T>;
  date: string;
  description?: string;
  sourceDocumentUrl?: string;
};

export type RecognitionEvent = OutcomeEvent<RecognitionEventType>;

export const recognitionStates = [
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

export type RecognitionState = LabelledValue<
  (typeof recognitionStates)[number]
>;

/** The employer as named in an outcome's title; `id` is its slug, when identified. */
export type Employer = {
  id: string | null;
  name: string;
};

export type Parties = {
  unions: string[];
  employer: Employer;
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

export type RecognitionBallot = {
  turnoutPercent: number;
  eligible: number;
  inFavor: BallotStats;
  against: BallotStats;
  spoiled: BallotStats;
};

export type RecognitionKeyDates = {
  applicationReceived: string;
  lastEvent: string;
  outcomeConcluded?: string;
  methodAgreed?: string;
};

export type RecognitionDuration = {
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

export type RecognitionCompanySic = {
  code: string;
  description: string;
  section: string;
};

/** A recognition outcome's employer, with its company record (all null without one). */
export type RecognitionEmployer = Employer & {
  type: "identified" | "unidentified" | null;
  /** Companies House name, only where it really differs from `name` (a trading or
   * former name, not just "Ltd" written as "LIMITED"). */
  registeredName: string | null;
  number: string | null;
  subtype: CompanySubtype | null;
  sics: RecognitionCompanySic[];
};

export type RecognitionOutcome = {
  title: string;
  reference: string;
  cacUrl: string;
  lastUpdated: string;
  state: RecognitionState;
  parties: { unions: string[]; employer: RecognitionEmployer };
  bargainingUnit?: OutcomeBargainingUnit;
  ballot?: RecognitionBallot;
  events: RecognitionEvent[];
  keyDates: RecognitionKeyDates;
  durations: {
    overall: RecognitionDuration;
    acceptance: RecognitionDuration;
  };
};

/**
 * Access outcomes (references like FTA/01/2026). Must match `display` from the
 * pipeline's access/transform.py. Event types are a subset of `recognitionEventTypes`,
 * so they share the recognition timeline icons and colours.
 */
export const accessEventTypes = [
  "application_received",
] as const satisfies readonly RecognitionEventType[];

export type AccessEventType = (typeof accessEventTypes)[number];

/**
 * Access outcomes have no state machine yet: its status is derived in the webapp from the
 * events (`getAccessState`). Values reuse recognition state names, so they share
 * badge colours.
 */
export const accessStates = ["pending_application_decision"] as const;

export type AccessState = LabelledValue<(typeof accessStates)[number]>;

export type AccessOutcome = {
  title: string;
  reference: string;
  cacUrl: string;
  lastUpdated: string;
  parties: Parties;
  events: OutcomeEvent<AccessEventType>[];
  keyDates: {
    applicationReceived: string | null;
    lastEvent: string | null;
  };
};

export const outcomeTypes = ["recognition", "access"] as const;
export type OutcomeType = (typeof outcomeTypes)[number];

/** An outcome of either kind, as the combined API returns it. */
export type Outcome =
  | (RecognitionOutcome & { outcomeType: "recognition" })
  | (AccessOutcome & { outcomeType: "access" });
