import { Types as OpenSearchTypes } from "@opensearch-project/opensearch";
import "server-only";
import { getCompanyTypeLabel } from "../company";
import { hasDeepProperty } from "../utils";

export type Bucket = { value: string | number; label?: string; count: number };

/**
 * Each named facet's buckets: none for a facet missing from the response, as all are
 * when a search matches no outcomes of the page's kind.
 */
export const normalizeBuckets = <const K extends string>(
  aggregations:
    | Record<string, OpenSearchTypes.Common_Aggregations.Aggregate>
    | undefined,
  names: readonly K[],
): Record<K, Bucket[]> =>
  Object.fromEntries(
    names.map((name) => {
      const agg = aggregations?.[facetPrefix + name];
      if (!agg || !("filtered" in agg)) {
        return [name, []];
      }
      const buckets = agg.filtered
        .buckets as OpenSearchTypes.Common_Aggregations.StringTermsBucket[];
      return [
        name,
        buckets.map(({ key, doc_count }) =>
          labelFacetBucket(name, {
            ...getFacetProps(key),
            count: doc_count,
          }),
        ),
      ];
    }),
  ) as Record<K, Bucket[]>;

export const facetPrefix = "facet.";

const nonMatchingFilters = (
  filters: OpenSearchTypes.Common_QueryDsl.QueryContainer[],
  name: string,
) => {
  const shouldKeepFilter = (
    filter: OpenSearchTypes.Common_QueryDsl.QueryContainer,
  ) => !hasDeepProperty({ _name: `filter-${name}` }, filter);

  return {
    bool: {
      filter: filters.filter(shouldKeepFilter),
    },
  };
};

export const facetAgg = (
  name: string,
  filters: OpenSearchTypes.Common_QueryDsl.QueryContainer[],
) => ({
  [facetPrefix + name]: {
    filter: nonMatchingFilters(filters, name),
    aggs: {
      filtered: {
        terms: {
          field: facetPrefix + name,
          size: 50,
        },
      },
    },
  },
});

/**
 * Names for the applied `parties.employer` ids, for their filter chips: one bucket per
 * title name, most common first. Global and filtered only by the ids, so other filters
 * or a text query that match nothing don't leave a chip without its name.
 */
export const employerLabelsAgg = (ids: string[] = []) =>
  ids.length === 0
    ? {}
    : {
        [facetPrefix + "parties.employer"]: {
          global: {},
          aggs: {
            ids: {
              filter: { terms: { "filter.parties.employer.id": ids } },
              aggs: {
                filtered: {
                  terms: {
                    field: facetPrefix + "parties.employer.id",
                    size: 50,
                  },
                },
              },
            },
          },
        },
      };

export const employerLabelsOf = (
  aggregations?: Record<string, OpenSearchTypes.Common_Aggregations.Aggregate>,
) => {
  const agg = aggregations?.[facetPrefix + "parties.employer"] as
    | { ids: OpenSearchTypes.Common_Aggregations.Aggregate }
    | undefined;
  return normalizeBuckets(
    agg && { [facetPrefix + "parties.employer"]: agg.ids },
    ["parties.employer"],
  );
};

export const histogramAgg = (
  name: string,
  filters: OpenSearchTypes.Common_QueryDsl.QueryContainer[],
  params: { min: number; max: number; interval: number },
) => ({
  [facetPrefix + name]: {
    filter: nonMatchingFilters(filters, name),
    aggs: {
      filtered: {
        histogram: {
          field: facetPrefix + name,
          interval: params.interval,
          hard_bounds: {
            min: params.min,
            max: params.max,
          },
          extended_bounds: {
            min: params.min,
            max: params.max,
          },
        },
      },
    },
  },
});

export const getFacetProps = (
  key: OpenSearchTypes.Common.FieldValue,
): { value: string | number; label?: string } => {
  switch (typeof key) {
    case "string":
      const p = JSON.parse(key);
      if (typeof p === "string") {
        return { value: p };
      }
      return { value: p.value, label: p.label };
    case "number":
      return { value: key };
    case "boolean":
      return { value: key.toString() };
    case "undefined":
      return { value: "" };
    default:
      return key as { value: string; label?: string };
  }
};

const labelFacetBucket = (name: string, bucket: Bucket): Bucket => {
  if (name === "parties.employer.type" && typeof bucket.value === "string") {
    return { ...bucket, label: getCompanyTypeLabel(bucket.value) };
  }
  return bucket;
};
