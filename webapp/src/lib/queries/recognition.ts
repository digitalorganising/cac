import { cacheLife } from "next/cache";
import "server-only";
import { RecognitionSortKey, SortOrder } from "../search-params";
import { RecognitionOutcome } from "../types";
import { getClient } from "./client";
import {
  FilterOptions,
  type OutcomeCounts,
  PaginationOptions,
  QueryOptions,
  bothIndices,
  byKindAgg,
  getFilters,
  getQuery,
  kindBucketsOf,
  recognitionIndex,
  searchOutcomes,
} from "./common";
import { Bucket, facetAgg, histogramAgg, normalizeBuckets } from "./facets";

export type GetRecognitionOutcomesOptions = PaginationOptions & {
  sortKey?: RecognitionSortKey;
  sortOrder?: SortOrder;
} & QueryOptions &
  FilterOptions;

export const RECOGNITION_PAGE_SIZE = 15;

export const getRecognitionOutcomes = async (
  {
    from,
    size,
    sortKey,
    sortOrder,
    ...queryOptions
  }: GetRecognitionOutcomesOptions,
  debug = false,
): Promise<{ size: number; docs: RecognitionOutcome[] }> => {
  "use cache";
  cacheLife("hours");

  return searchOutcomes<RecognitionOutcome>(
    {
      index: recognitionIndex,
      from,
      size,
      should: getQuery(queryOptions),
      filter: getFilters(queryOptions),
      sort: getSort(sortKey, sortOrder),
      label: "recognition outcomes",
    },
    debug,
  );
};

const getSort = (sortKey?: RecognitionSortKey, sortOrder?: "asc" | "desc") => {
  const documentKeys = {
    lastEvent: "filter.keyDates.lastEvent",
    applicationDate: "filter.keyDates.applicationReceived",
    concludedDate: "filter.keyDates.outcomeConcluded",
    bargainingUnitSize: "filter.bargainingUnit.size",
  } as const;
  const tieBreak = { id: { order: "asc" as const } };

  const documentKey =
    sortKey && sortKey !== "relevance" ? documentKeys[sortKey] : undefined;
  if (sortKey && documentKey) {
    return [{ [documentKey]: { order: sortOrder ?? "desc" } }, tieBreak];
  }

  return [
    { _score: { order: "desc" as const } },
    { "filter.keyDates.lastEvent": { order: "desc" as const } },
    tieBreak,
  ];
};

export const recognitionCoreMultiSelectFacetNames = [
  "parties.unions",
  "state",
  "events.type",
] as const;
export const recognitionCompanyMultiSelectFacetNames = [
  "company.type",
  "company.sics.section",
  "company.sics.code",
] as const;
export const recognitionMultiSelectFacetNames = [
  ...recognitionCoreMultiSelectFacetNames,
  ...recognitionCompanyMultiSelectFacetNames,
] as const;
export type RecognitionMultiSelectFacet =
  (typeof recognitionMultiSelectFacetNames)[number];
export const recognitionHistogramFacetNames = ["bargainingUnit.size"] as const;
export type RecognitionHistogramFacet =
  (typeof recognitionHistogramFacetNames)[number];

export type RecognitionFacets = {
  multiSelect: Record<RecognitionMultiSelectFacet, Bucket[]>;
  histogram: Record<RecognitionHistogramFacet, Bucket[]>;
  /** Each tab's count for this search, from the same request. */
  counts: OutcomeCounts;
};

export type GetRecognitionFacetsOptions = QueryOptions & FilterOptions;

// A search matching no recognition outcomes has no recognition bucket, so no facets
const bucketsFor = <const K extends string>(
  buckets: Record<string, Bucket[]>,
  names: readonly K[],
): Record<K, Bucket[]> =>
  Object.fromEntries(
    names.map((name) => [name, buckets[name] ?? []]),
  ) as Record<K, Bucket[]>;

export const getRecognitionFacets = async (
  options: GetRecognitionFacetsOptions,
  debug = false,
): Promise<RecognitionFacets> => {
  "use cache";
  cacheLife("hours");

  const client = await getClient();
  const filters = getFilters(options);
  const body = {
    size: 0,
    query: {
      bool: {
        should: getQuery(options),
      },
    },
    aggs: byKindAgg(filters, {
      ...facetAgg("parties.unions", filters),
      ...facetAgg("state", filters),
      ...facetAgg("events.type", filters),
      ...facetAgg("company.type", filters),
      ...facetAgg("company.sics.section", filters),
      ...facetAgg("company.sics.code", filters),
      ...histogramAgg("bargainingUnit.size", filters, {
        // These are magic numbers that make the histogram look nice
        min: 0,
        max: 250,
        interval: 5,
      }),
    }),
  };
  if (debug) {
    console.log("Request body (facets):", body);
  }
  const response = await client.search({ index: bothIndices, body });

  if (debug) {
    console.log("Response body (facets):", response.body);
  }

  const { counts, facets } = kindBucketsOf(response.body.aggregations);
  const bucketedFacets = normalizeBuckets(facets.recognition ?? {}, [
    ...recognitionMultiSelectFacetNames,
    ...recognitionHistogramFacetNames,
  ]);
  return {
    multiSelect: bucketsFor(bucketedFacets, recognitionMultiSelectFacetNames),
    histogram: bucketsFor(bucketedFacets, recognitionHistogramFacetNames),
    counts,
  };
};
