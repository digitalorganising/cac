import { Types as OpenSearchTypes } from "@opensearch-project/opensearch";
import "server-only";
import type { OutcomeTab } from "../outcome-tabs";
import { outcomeTypeOfIndex } from "../outcome-type";
import type { OutcomeType } from "../types";
import { getClient } from "./client";

// An unset index would make OpenSearch search every index, so fail loudly instead
const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
};

export const recognitionIndex = requiredEnv("RECOGNITION_INDEX");
export const accessIndex = requiredEnv("ACCESS_INDEX");

/** Both indexed indices, for searches over both kinds (All, facet counts). */
export const bothIndices = `${recognitionIndex},${accessIndex}`;

export type PaginationOptions = {
  from: number;
  size: number;
};

export type QueryOptions = {
  query?: string;
};

export type FilterOptions = {
  "parties.unions"?: string[];
  "parties.employer"?: string[];
  "parties.employer.name"?: string[];
  reference?: string[];
  state?: string[];
  "events.type"?: string[];
  "parties.employer.type"?: string[];
  "parties.employer.sics.section"?: string[];
  "parties.employer.sics.code"?: string[];
  "events.date.from"?: string;
  "events.date.to"?: string;
  "bargainingUnit.size.from"?: number;
  "bargainingUnit.size.to"?: number;
  "durations.overall.from"?: number;
  "durations.overall.to"?: number;
};

export const filterPrefix = "filter.";

const filterMatch = (name: string) => (query: string) => ({
  match: {
    [filterPrefix + name]: {
      query,
      minimum_should_match: "3<-25%",
      _name: `filter-${name}`,
    },
  },
});

const filterText = (name: string, query?: string[]) => {
  if (!query || query.length === 0) {
    return [];
  }

  if (query.length === 1) {
    return [filterMatch(name)(query[0])];
  }

  return [
    {
      bool: {
        should: query.map(filterMatch(name)),
        _name: `filter-${name}`,
      },
    },
  ];
};

const filterKeyword = (name: string, query?: string[]) => {
  if (!query || query.length === 0) {
    return [];
  }

  return [
    {
      terms: {
        [filterPrefix + name]: query,
        _name: `filter-${name}`,
      },
    },
  ];
};

const filterRange = <T extends string | number>(
  name: string,
  from?: T,
  to?: T,
) => {
  if (!from && !to) {
    return [];
  }

  return [
    {
      range: {
        [filterPrefix + name]: {
          gte: from,
          lte: to,
          _name: `filter-${name}`,
        },
      },
    },
  ];
};

const filterDuration = (from?: number, to?: number) => {
  if (!from && !to) {
    return [];
  }

  return [
    {
      bool: {
        should: [
          {
            bool: {
              filter: [
                {
                  term: {
                    [filterPrefix + "durations.overall.relation"]: "eq",
                  },
                },
                ...filterRange("durations.overall.value", from, to),
              ],
            },
          },
          {
            bool: {
              filter: [
                {
                  term: {
                    [filterPrefix + "durations.overall.relation"]: "gte",
                  },
                },
                {
                  script: {
                    script: {
                      source: `
                        ZoneId london = ZoneId.of("Europe/London");
                        ZonedDateTime applicationReceived = doc['filter.keyDates.applicationReceived'].value.withZoneSameInstant(london);
                        long duration = params.now - applicationReceived.toEpochSecond();
                        if (params.from != null && params.to != null) {
                          return duration >= params.from && duration <= params.to;
                        } else if (params.from != null) {
                          return duration >= params.from;
                        } else {
                          return duration <= params.to;
                        }
                    `,
                      params: {
                        from: from ?? null,
                        to: to ?? null,
                        now: Math.floor(Date.now() / 1000),
                      },
                    },
                  },
                },
              ],
            },
          },
        ],
        _name: `filter-duration`,
      },
    } as OpenSearchTypes.Common_QueryDsl.QueryContainer,
  ];
};

export const getFilters = ({
  "parties.unions": unions,
  "parties.employer": employer,
  "parties.employer.name": employerName,
  reference,
  state,
  "events.type": eventsType,
  "parties.employer.type": employerType,
  "parties.employer.sics.section": employerSicsSection,
  "parties.employer.sics.code": employerSicsCode,
  "events.date.from": eventsDateFrom,
  "events.date.to": eventsDateTo,
  "bargainingUnit.size.from": bargainingUnitSizeFrom,
  "bargainingUnit.size.to": bargainingUnitSizeTo,
  "durations.overall.from": durationsOverallFrom,
  "durations.overall.to": durationsOverallTo,
}: FilterOptions): OpenSearchTypes.Common_QueryDsl.QueryContainer[] =>
  [
    filterText("parties.unions", unions),
    // Named for the employer, not its id field (RFC 037: see AGENTS.md)
    filterKeyword("parties.employer.id", employer),
    filterText("parties.employer.name", employerName),
    filterKeyword("state", state),
    filterKeyword("events.type", eventsType),
    filterKeyword("parties.employer.type", employerType),
    filterKeyword("parties.employer.sics.section", employerSicsSection),
    filterKeyword("parties.employer.sics.code", employerSicsCode),
    filterKeyword("reference", reference),
    filterRange("events.date", eventsDateFrom, eventsDateTo),
    filterRange(
      "bargainingUnit.size",
      bargainingUnitSizeFrom,
      bargainingUnitSizeTo,
    ),
    filterDuration(durationsOverallFrom, durationsOverallTo),
  ].flat();

export const getQuery = ({ query }: QueryOptions) =>
  query
    ? [
        {
          match: {
            full_text: query,
          },
        },
      ]
    : [{ match_all: {} }];

type QueryContainer = OpenSearchTypes.Common_QueryDsl.QueryContainer;
type Aggregate = OpenSearchTypes.Common_Aggregations.Aggregate;

export type OutcomeCounts = Record<OutcomeTab, number>;

type KindBucket = Record<string, Aggregate> & {
  key: string;
  matching: { doc_count: number };
};

/**
 * Splits a facet request on both indices by kind, with a terms aggregation on `_index`
 * (Bonsai can aggregate on `_index` but matches nothing when queried on it). In each kind's
 * bucket, `matching` counts the outcomes the page's filters match, for the tabs, and `aggs`
 * (a one-kind page's facets) are computed over that kind only.
 */
export const byKindAgg = (
  filters: QueryContainer[],
  aggs: Record<string, unknown> = {},
) => ({
  byKind: {
    terms: { field: "_index", size: 10 },
    aggs: { matching: { filter: { bool: { filter: filters } } }, ...aggs },
  },
});

/** Each tab's count, and each kind's facet aggregations, from a byKindAgg response. */
export const kindBucketsOf = (aggregations?: Record<string, Aggregate>) => {
  const counts: OutcomeCounts = { all: 0, recognition: 0, access: 0 };
  const facets: Partial<Record<OutcomeType, Record<string, Aggregate>>> = {};
  const byKind = aggregations?.byKind as { buckets: KindBucket[] } | undefined;
  for (const bucket of byKind?.buckets ?? []) {
    const type = outcomeTypeOfIndex(bucket.key);
    counts[type] += bucket.matching.doc_count;
    counts.all += bucket.matching.doc_count;
    facets[type] = bucket;
  }
  return { counts, facets };
};

export type SearchOutcomesRequest = {
  index: string;
  from: number;
  size: number;
  should: QueryContainer[];
  filter: QueryContainer[];
  sort: OpenSearchTypes.Common.SortOptions[];
  /** Names the request in debug logs. */
  label: string;
  /** dfs_query_then_fetch ranks hits from several indices on shared statistics. */
  searchType?: "dfs_query_then_fetch";
};

/** The query every outcomes search runs: the text query (required) within the filters. */
export const outcomesQuery = (
  should: QueryContainer[],
  filter: QueryContainer[],
): QueryContainer => ({
  bool: {
    should,
    // Beside a filter, should clauses are optional unless this is set, so a text
    // query would only rank the filtered outcomes instead of narrowing them
    minimum_should_match: 1,
    filter,
  },
});

type HitsTotal = number | { value: number } | undefined;

export const totalHitsOf = (total: HitsTotal): number =>
  typeof total === "number" ? total : (total?.value ?? 0);

/**
 * Runs a paginated search against one or more indexed outcomes indices and returns each
 * hit's index and `display`. Callers choose the index, filters and sort.
 */
export const searchOutcomeHits = async <T>(
  {
    index,
    from,
    size,
    should,
    filter,
    sort,
    label,
    searchType,
  }: SearchOutcomesRequest,
  debug = false,
): Promise<{ size: number; hits: { index: string; display: T }[] }> => {
  const client = await getClient();
  const body = {
    from,
    size,
    track_total_hits: true,
    query: outcomesQuery(should, filter),
    sort,
    _source: ["display"],
  };

  if (debug) {
    console.log(`Request body (${label}):`);
    console.dir(body, { depth: null });
  }

  const response = await client.search({
    index,
    body,
    ...(searchType ? { search_type: searchType } : {}),
  });

  if (debug) {
    console.log(`Response body (${label}):`);
    console.dir(response.body);
  }

  return {
    size: totalHitsOf(response.body.hits.total),
    hits: response.body.hits.hits.map((hit) => ({
      index: hit._index,
      display: (hit._source as { display: T }).display,
    })),
  };
};

/** Like searchOutcomeHits, for one kind of outcome: just each hit's `display`. */
export const searchOutcomes = async <T>(
  request: SearchOutcomesRequest,
  debug = false,
): Promise<{ size: number; docs: T[] }> => {
  const { size, hits } = await searchOutcomeHits<T>(request, debug);
  return { size, docs: hits.map((hit) => hit.display) };
};
