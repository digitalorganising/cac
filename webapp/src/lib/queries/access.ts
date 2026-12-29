import { cacheLife } from "next/cache";
import "server-only";
import {
  AccessSearchParams,
  SortOrder,
  accessSortKeys,
} from "../search-params";
import { AccessOutcome } from "../types";
import { getClient } from "./client";
import {
  FilterOptions,
  type OutcomeCounts,
  PaginationOptions,
  QueryOptions,
  accessIndex,
  bothIndices,
  byKindAgg,
  getFilters,
  getQuery,
  kindBucketsOf,
  searchOutcomes,
} from "./common";
import {
  Bucket,
  employerLabelsAgg,
  employerLabelsOf,
  facetAgg,
  normalizeBuckets,
} from "./facets";

// Access outcomes live in their own index, with a subset of the recognition filters.
export type AccessFilterOptions = Pick<
  FilterOptions,
  "parties.unions" | "parties.employer" | "parties.employer.name" | "reference"
>;

export type AccessSortKey = (typeof accessSortKeys)[number];

export type GetAccessOutcomesOptions = PaginationOptions &
  QueryOptions &
  AccessFilterOptions & {
    sortKey?: AccessSortKey;
    sortOrder?: SortOrder;
  };

export const ACCESS_PAGE_SIZE = 15;

export const accessParamsToOptions = (
  pageSize: number,
  params: AccessSearchParams,
): GetAccessOutcomesOptions => {
  const [sortKey, sortOrder] = params.sort.split("-") as [
    AccessSortKey,
    SortOrder,
  ];
  return {
    from: (params.page - 1) * pageSize,
    size: pageSize,
    query: params.query ?? undefined,
    "parties.unions": params["parties.unions"],
    "parties.employer": params["parties.employer"],
    "parties.employer.name": params["parties.employer.name"],
    reference: params.reference ? [params.reference] : undefined,
    sortKey,
    sortOrder,
  };
};

const applicationReceivedField = "filter.keyDates.applicationReceived";

const getSort = (sortKey?: AccessSortKey, sortOrder?: SortOrder) => {
  const tieBreak = { id: { order: "asc" as const } };
  if (sortKey === "applicationDate") {
    return [
      { [applicationReceivedField]: { order: sortOrder ?? "desc" } },
      tieBreak,
    ];
  }
  return [
    { _score: { order: "desc" as const } },
    { [applicationReceivedField]: { order: "desc" as const } },
    tieBreak,
  ];
};

export const getAccessOutcomes = async (
  { from, size, sortKey, sortOrder, ...queryOptions }: GetAccessOutcomesOptions,
  debug = false,
): Promise<{ size: number; docs: AccessOutcome[] }> => {
  "use cache";
  cacheLife("hours");

  return searchOutcomes<AccessOutcome>(
    {
      index: accessIndex,
      from,
      size,
      should: getQuery(queryOptions),
      filter: getFilters(queryOptions),
      sort: getSort(sortKey, sortOrder),
      label: "access",
    },
    debug,
  );
};

export const accessMultiSelectFacetNames = ["parties.unions"] as const;
export type AccessMultiSelectFacet =
  (typeof accessMultiSelectFacetNames)[number];

export type AccessFacets = {
  multiSelect: Record<AccessMultiSelectFacet | "parties.employer", Bucket[]>;
  /** Each tab's count for this search, from the same request. */
  counts: OutcomeCounts;
};

export const getAccessFacets = async (
  options: QueryOptions & AccessFilterOptions,
  debug = false,
): Promise<AccessFacets> => {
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
    aggs: {
      ...employerLabelsAgg(options["parties.employer"]),
      ...byKindAgg(
        filters,
        Object.assign(
          {},
          ...accessMultiSelectFacetNames.map((name) => facetAgg(name, filters)),
        ),
      ),
    },
  };
  if (debug) {
    console.log("Request body (access facets):", body);
  }
  const response = await client.search({ index: bothIndices, body });
  if (debug) {
    console.log("Response body (access facets):", response.body);
  }

  const { counts, facets } = kindBucketsOf(response.body.aggregations);
  const buckets = normalizeBuckets(
    facets.access ?? {},
    accessMultiSelectFacetNames,
  );
  return {
    multiSelect: {
      ...(Object.fromEntries(
        accessMultiSelectFacetNames.map((name) => [name, buckets[name] ?? []]),
      ) as Record<AccessMultiSelectFacet, Bucket[]>),
      ...employerLabelsOf(response.body.aggregations),
    },
    counts,
  };
};
