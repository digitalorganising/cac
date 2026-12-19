import { cacheLife } from "next/cache";
import "server-only";
import type { GetOutcomesOptions } from "../api/outcomes-params";
import { withOutcomeType } from "../outcome-type";
import type { OutcomesSortKey, SortOrder } from "../search-params";
import type { AccessOutcome, Outcome, RecognitionOutcome } from "../types";
import {
  accessIndex,
  getFilters,
  getQuery,
  recognitionIndex,
  searchOutcomeHits,
} from "./common";

// Both kinds in one search: only fields present in both indexed mappings
const sortFields = {
  applicationDate: "filter.keyDates.applicationReceived",
  lastUpdated: "filter.lastUpdated",
} as const;

const getSort = (sortKey?: OutcomesSortKey, sortOrder?: SortOrder) => {
  const tieBreak = { id: { order: "asc" as const } };
  if (sortKey && sortKey !== "relevance") {
    return [
      { [sortFields[sortKey]]: { order: sortOrder ?? "desc" } },
      tieBreak,
    ];
  }
  return [
    { _score: { order: "desc" as const } },
    { [sortFields.lastUpdated]: { order: "desc" as const } },
    tieBreak,
  ];
};

/** Recognition and access outcomes together, each labelled with its outcomeType. */
export const getOutcomes = async (
  { from, size, sortKey, sortOrder, ...queryOptions }: GetOutcomesOptions,
  debug = false,
): Promise<{ size: number; docs: Outcome[] }> => {
  "use cache";
  cacheLife("hours");

  const { size: total, hits } = await searchOutcomeHits<
    RecognitionOutcome | AccessOutcome
  >(
    {
      index: `${recognitionIndex},${accessIndex}`,
      from,
      size,
      should: getQuery(queryOptions),
      filter: getFilters(queryOptions),
      sort: getSort(sortKey, sortOrder),
      label: "outcomes",
      searchType: "dfs_query_then_fetch",
    },
    debug,
  );
  return { size: total, docs: hits.map(withOutcomeType) };
};
