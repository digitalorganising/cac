import { cacheLife } from "next/cache";
import "server-only";
import type { GetOutcomesOptions } from "../api/outcomes-params";
import { withOutcomeType } from "../outcome-type";
import type { OutcomesSortKey, SortOrder } from "../search-params";
import type { AccessOutcome, Outcome, RecognitionOutcome } from "../types";
import {
  type AccessFacets,
  type AccessFilterOptions,
  type AccessMultiSelectFacet,
  accessMultiSelectFacetNames,
} from "./access";
import { getClient } from "./client";
import {
  type QueryOptions,
  bothIndices,
  byKindAgg,
  getFilters,
  getQuery,
  kindBucketsOf,
  searchOutcomeHits,
} from "./common";
import {
  Bucket,
  employerLabelsAgg,
  employerLabelsOf,
  facetAgg,
  normalizeBuckets,
} from "./facets";

// Both kinds in one search: only fields present in both indexed mappings. The same
// fields as the recognition tab's sorts, so both tabs list recognition outcomes alike.
const sortFields = {
  applicationDate: "filter.keyDates.applicationReceived",
  lastEvent: "filter.keyDates.lastEvent",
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
    { [sortFields.lastEvent]: { order: "desc" as const } },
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
      index: bothIndices,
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

/**
 * Facets for All: the unions facet, over both indices (both mappings have it), and each
 * tab's count.
 */
export const getOutcomesFacets = async (
  options: QueryOptions & AccessFilterOptions,
  debug = false,
): Promise<AccessFacets> => {
  "use cache";
  cacheLife("hours");

  const client = await getClient();
  const filters = getFilters(options);
  const body = {
    size: 0,
    query: { bool: { should: getQuery(options) } },
    aggs: Object.assign(
      byKindAgg(filters),
      employerLabelsAgg(options["parties.employer"]),
      ...accessMultiSelectFacetNames.map((name) => facetAgg(name, filters)),
    ),
  };
  if (debug) {
    console.log("Request body (outcomes facets):", JSON.stringify(body));
  }
  const response = await client.search({ index: bothIndices, body });
  const buckets = normalizeBuckets(
    response.body.aggregations ?? {},
    accessMultiSelectFacetNames,
  );
  return {
    multiSelect: {
      ...(Object.fromEntries(
        accessMultiSelectFacetNames.map((name) => [name, buckets[name] ?? []]),
      ) as Record<AccessMultiSelectFacet, Bucket[]>),
      ...employerLabelsOf(response.body.aggregations),
    },
    counts: kindBucketsOf(response.body.aggregations).counts,
  };
};
