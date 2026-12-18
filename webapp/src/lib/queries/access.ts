import { cacheLife } from "next/cache";
import "server-only";
import {
  AccessSearchParams,
  SortOrder,
  accessSortKeys,
} from "../search-params";
import { AccessCase } from "../types";
import { getClient } from "./client";
import {
  FilterOptions,
  PaginationOptions,
  QueryOptions,
  accessIndex,
  getFilters,
  getQuery,
  searchCases,
} from "./common";
import { Bucket, facetAgg, normalizeBuckets } from "./facets";

// Access cases live in their own index, with a subset of the recognition filters.
export type AccessFilterOptions = Pick<
  FilterOptions,
  "parties.unions" | "parties.employer" | "reference"
>;

export type AccessSortKey = (typeof accessSortKeys)[number];

export type GetAccessCasesOptions = PaginationOptions &
  QueryOptions &
  AccessFilterOptions & {
    sortKey?: AccessSortKey;
    sortOrder?: SortOrder;
  };

export const ACCESS_PAGE_SIZE = 15;

export const accessParamsToOptions = (
  pageSize: number,
  params: AccessSearchParams,
): GetAccessCasesOptions => {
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

export const getAccessCases = async (
  { from, size, sortKey, sortOrder, ...queryOptions }: GetAccessCasesOptions,
  debug = false,
): Promise<{ size: number; docs: AccessCase[] }> => {
  "use cache";
  cacheLife("hours");

  return searchCases<AccessCase>(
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
  multiSelect: Record<AccessMultiSelectFacet, Bucket[]>;
};

export const getAccessFacets = async (
  options: QueryOptions & AccessFilterOptions,
  debug = false,
): Promise<AccessFacets> => {
  "use cache: remote";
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
    aggs: Object.assign(
      {},
      ...accessMultiSelectFacetNames.map((name) => facetAgg(name, filters)),
    ),
  };
  if (debug) {
    console.log("Request body (access facets):", body);
  }
  const response = await client.search({ index: accessIndex, body });
  if (debug) {
    console.log("Response body (access facets):", response.body);
  }

  const buckets = normalizeBuckets(
    response.body.aggregations ?? {},
    accessMultiSelectFacetNames,
  );
  return {
    multiSelect: Object.fromEntries(
      accessMultiSelectFacetNames.map((name) => [name, buckets[name] ?? []]),
    ) as Record<AccessMultiSelectFacet, Bucket[]>,
  };
};
