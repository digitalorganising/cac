import { cacheLife } from "next/cache";
import "server-only";
import { SortKey } from "../search-params";
import { Outcome } from "../types";
import {
  FilterOptions,
  PaginationOptions,
  QueryOptions,
  SortOptions,
  getFilters,
  getQuery,
  outcomesIndex,
  searchCases,
} from "./common";

export type GetOutcomesOptions = PaginationOptions &
  SortOptions &
  QueryOptions &
  FilterOptions;

export const PAGE_SIZE = 15;

export const getOutcomes = async (
  { from, size, sortKey, sortOrder, ...queryOptions }: GetOutcomesOptions,
  debug = false,
): Promise<{ size: number; docs: Outcome[] }> => {
  "use cache";
  cacheLife("hours");

  return searchCases<Outcome>(
    {
      index: outcomesIndex,
      from,
      size,
      should: getQuery(queryOptions),
      filter: getFilters(queryOptions),
      sort: getSort(sortKey, sortOrder),
      label: "outcomes",
    },
    debug,
  );
};

const getSort = (sortKey?: SortKey, sortOrder?: "asc" | "desc") => {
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
