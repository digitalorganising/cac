import type {
  FilterOptions,
  PaginationOptions,
  QueryOptions,
} from "@/lib/queries/common";
import {
  type OutcomesSearchParams,
  type OutcomesSortKey,
  type SortOrder,
  outcomesSearchParamsParser,
  outcomesSortPermutations,
} from "@/lib/search-params";

export type GetOutcomesOptions = PaginationOptions &
  QueryOptions &
  Pick<
    FilterOptions,
    | "parties.unions"
    | "parties.employer"
    | "parties.employer.name"
    | "reference"
  > & {
    sortKey?: OutcomesSortKey;
    sortOrder?: SortOrder;
  };

const otherRoutes =
  "Use /api/outcomes/recognition or /api/outcomes/access for the others.";

/**
 * Why /api/outcomes can't serve these params, or null if it can. Checked before
 * parsing, because nuqs silently replaces values it doesn't recognise with defaults:
 * an old recognition-only call must fail, not get a mixed list.
 */
export const outcomesParamsError = (params: URLSearchParams): string | null => {
  for (const key of params.keys()) {
    if (!Object.hasOwn(outcomesSearchParamsParser, key)) {
      return `Unsupported parameter "${key}" for /api/outcomes, which only accepts parameters shared by recognition and access outcomes. ${otherRoutes}`;
    }
  }
  const sort = params.get("sort");
  if (
    sort !== null &&
    !(outcomesSortPermutations as readonly string[]).includes(sort)
  ) {
    return `Unsupported sort "${sort}" for /api/outcomes; use one of ${outcomesSortPermutations.join(", ")}. ${otherRoutes}`;
  }
  const page = params.get("page");
  if (page !== null && !/^[1-9]\d*$/.test(page)) {
    return `Invalid page "${page}": use a whole number from 1.`;
  }
  return null;
};

export const outcomesParamsToOptions = (
  pageSize: number,
  params: OutcomesSearchParams,
): GetOutcomesOptions => {
  const [sortKey, sortOrder] = params.sort.split("-") as [
    OutcomesSortKey,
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
