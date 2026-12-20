import { sharedParamsOf } from "./outcome-tabs";
import {
  type AccessSearchParams,
  type OutcomesSearchParams,
  type RecognitionSearchParams,
  accessUrl,
  addParamValue,
  outcomesUrl,
  recognitionUrl,
} from "./search-params";

// Cards get their links from the page showing them, so a card links within its tab.

export type SharedFilterKey = "parties.unions" | "parties.employer";
export type RecognitionFilterKey =
  | "company.type"
  | "company.sics.section"
  | "company.sics.code";

export type OutcomeHrefs = {
  /** The tab filtered to just this outcome. */
  reference(reference: string): string;
  /** The current search with this union or employer added. */
  filter(key: SharedFilterKey, value: string): string;
};

export type RecognitionHrefs = OutcomeHrefs & {
  /** A filter only recognition outcomes have. */
  recognitionFilter(key: RecognitionFilterKey, value: string): string;
};

export const recognitionHrefs = (
  params: RecognitionSearchParams,
): RecognitionHrefs => ({
  reference: (reference) => recognitionUrl({ reference }),
  filter: (key, value) => recognitionUrl(addParamValue(params, key, value)),
  recognitionFilter: (key, value) =>
    recognitionUrl(addParamValue(params, key, value)),
});

export const accessHrefs = (params: AccessSearchParams): OutcomeHrefs => ({
  reference: (reference) => accessUrl({ reference }),
  filter: (key, value) => accessUrl(addParamValue(params, key, value)),
});

/** On All: shared filters stay on All; recognition-only ones open the recognition tab. */
export const outcomesHrefs = (
  params: OutcomesSearchParams,
): RecognitionHrefs => ({
  reference: (reference) => outcomesUrl({ reference }),
  filter: (key, value) => outcomesUrl(addParamValue(params, key, value)),
  recognitionFilter: (key, value) =>
    recognitionUrl(
      addParamValue(
        sharedParamsOf(params) as Partial<RecognitionSearchParams>,
        key,
        value,
      ),
    ),
});
