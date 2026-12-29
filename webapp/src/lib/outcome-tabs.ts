import {
  type OutcomesSearchParams,
  accessUrl,
  outcomesUrl,
  recognitionUrl,
} from "./search-params";

// The search pages' tabs: All (both kinds), Recognition and Access

export const outcomeTabs = ["all", "recognition", "access"] as const;
export type OutcomeTab = (typeof outcomeTabs)[number];

export const tabLabels: Record<OutcomeTab, string> = {
  all: "All",
  recognition: "Recognition",
  access: "Access",
};

export const searchPlaceholders: Record<OutcomeTab, string> = {
  all: "Search outcomes...",
  recognition: "Search recognition outcomes...",
  access: "Search access outcomes...",
};

/** The params every tab understands; switching tabs keeps only these. */
export const sharedParamKeys = [
  "query",
  "parties.unions",
  "parties.employer",
  "parties.employer.name",
  "reference",
] as const;

export type SharedSearchParams = Pick<
  OutcomesSearchParams,
  (typeof sharedParamKeys)[number]
>;

export const sharedParamsOf = (
  params: Partial<SharedSearchParams> & object,
): Partial<SharedSearchParams> =>
  Object.fromEntries(
    sharedParamKeys
      .filter((key) => key in params)
      .map((key) => [key, params[key]]),
  );

/** A tab's URL, carrying only the shared params (no page, no sort). */
export const tabUrl = (
  tab: OutcomeTab,
  params: Partial<SharedSearchParams> & object,
): string => {
  const shared = sharedParamsOf(params);
  switch (tab) {
    case "all":
      return outcomesUrl(shared);
    case "recognition":
      return recognitionUrl(shared);
    case "access":
      return accessUrl(shared);
  }
};
