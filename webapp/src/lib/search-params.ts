import {
  ParserBuilder,
  createParser,
  createSearchParamsCache,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsIsoDate,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import { recognitionEventTypes, recognitionStates } from "./types";

// Shared parser definitions: both kinds' params are built from these.

export const recognitionSortKeys = [
  "relevance",
  "lastEvent",
  "applicationDate",
  "concludedDate",
  "bargainingUnitSize",
] as const;
// Both kinds together (/api/outcomes): only fields both indices have
export const outcomesSortKeys = [
  "relevance",
  "applicationDate",
  "lastEvent",
] as const satisfies readonly RecognitionSortKey[];
const sortOrders = ["asc", "desc"] as const;

export type RecognitionSortKey = (typeof recognitionSortKeys)[number];
export type OutcomesSortKey = (typeof outcomesSortKeys)[number];
export type SortKey = RecognitionSortKey | OutcomesSortKey;
export type SortOrder = (typeof sortOrders)[number];

const sortPermutationsOf = <const K extends SortKey>(keys: readonly K[]) =>
  keys.flatMap((key) =>
    sortOrders.map((order): `${K}-${SortOrder}` => `${key}-${order}`),
  );

const parseAsUniqueArrayOf = <T>(
  valueParser: ParserBuilder<T>,
  separator?: string,
) => {
  const unique = (value: T[]): T[] => Array.from(new Set(value));
  const arrayParser = parseAsArrayOf(valueParser, separator).withDefault([]);
  return createParser({
    parse: (value: string) => unique(arrayParser.parse(value) ?? []),
    serialize: (value: T[]) => arrayParser.serialize(unique(value)),
    eq: (a, b) => {
      if (a === b) {
        return true;
      }
      if (a.length !== b.length) {
        return false;
      }
      const setB = new Set(b);
      return a.every((v) => setB.has(v));
    },
  }).withDefault([]);
};

// A page below 1 (or not a whole number) is ignored, so it falls back to the first page
const parseAsPage = createParser({
  parse: (value) => {
    const page = parseAsInteger.parse(value);
    return page !== null && page >= 1 ? page : null;
  },
  serialize: String,
});

const sharedParsers = {
  query: parseAsString,
  page: parseAsPage.withDefault(1),
  "parties.unions": parseAsUniqueArrayOf(parseAsString),
  "parties.employer": parseAsUniqueArrayOf(parseAsString),
  "parties.employer.name": parseAsUniqueArrayOf(parseAsString),
  reference: parseAsString,
  debug: parseAsBoolean.withDefault(false),
};

export const recognitionSearchParamsParser = {
  query: sharedParsers.query,
  page: sharedParsers.page,
  sort: parseAsStringLiteral(
    sortPermutationsOf(recognitionSortKeys),
  ).withDefault("relevance-desc"),
  "parties.unions": sharedParsers["parties.unions"],
  "parties.employer": sharedParsers["parties.employer"],
  "parties.employer.name": sharedParsers["parties.employer.name"],
  reference: sharedParsers.reference,
  state: parseAsUniqueArrayOf(parseAsStringLiteral(recognitionStates)),
  "bargainingUnit.size.from": parseAsInteger,
  "bargainingUnit.size.to": parseAsInteger,
  "durations.overall.from": parseAsInteger,
  "durations.overall.to": parseAsInteger,
  "events.type": parseAsUniqueArrayOf(
    parseAsStringLiteral(recognitionEventTypes),
  ),
  "parties.employer.type": parseAsUniqueArrayOf(parseAsString),
  "parties.employer.sics.section": parseAsUniqueArrayOf(parseAsString),
  "parties.employer.sics.code": parseAsUniqueArrayOf(parseAsString),
  "events.date.from": parseAsIsoDate,
  "events.date.to": parseAsIsoDate,
  debug: sharedParsers.debug,
};

export const recognitionSearchParamsCache = createSearchParamsCache(
  recognitionSearchParamsParser,
);

export const recognitionSearchParamsSerializer = createSerializer(
  recognitionSearchParamsParser,
);

export type RecognitionSearchParams = inferParserType<
  typeof recognitionSearchParamsParser
>;

export const outcomesPath = "/";
export const recognitionPath = "/recognition";
export const accessPath = "/access";

/** Builds a URL for the recognition outcomes search page. */
export const recognitionUrl = (values: Partial<RecognitionSearchParams>) =>
  recognitionSearchParamsSerializer(recognitionPath, values);

// Access outcomes (/access). Sort keys are a subset of the recognition ones, so the
// shared client-side query state hooks accept them.
export const accessSortKeys = [
  "relevance",
  "applicationDate",
] as const satisfies readonly SortKey[];

export const accessSearchParamsParser = {
  query: sharedParsers.query,
  page: sharedParsers.page,
  sort: parseAsStringLiteral(sortPermutationsOf(accessSortKeys)).withDefault(
    "relevance-desc",
  ),
  "parties.unions": sharedParsers["parties.unions"],
  "parties.employer": sharedParsers["parties.employer"],
  "parties.employer.name": sharedParsers["parties.employer.name"],
  reference: sharedParsers.reference,
  debug: sharedParsers.debug,
};

export const accessSearchParamsCache = createSearchParamsCache(
  accessSearchParamsParser,
);

export const accessSearchParamsSerializer = createSerializer(
  accessSearchParamsParser,
);

export type AccessSearchParams = inferParserType<
  typeof accessSearchParamsParser
>;

/** Builds a URL for the access outcomes search page. */
export const accessUrl = (values: Partial<AccessSearchParams>) =>
  accessSearchParamsSerializer(accessPath, values);

// Both kinds together (/api/outcomes): only the params they share
export const outcomesSortPermutations = sortPermutationsOf(outcomesSortKeys);

export const outcomesSearchParamsParser = {
  query: sharedParsers.query,
  page: sharedParsers.page,
  sort: parseAsStringLiteral(outcomesSortPermutations).withDefault(
    "relevance-desc",
  ),
  "parties.unions": sharedParsers["parties.unions"],
  "parties.employer": sharedParsers["parties.employer"],
  "parties.employer.name": sharedParsers["parties.employer.name"],
  reference: sharedParsers.reference,
  debug: sharedParsers.debug,
};

export const outcomesSearchParamsCache = createSearchParamsCache(
  outcomesSearchParamsParser,
);

export const outcomesSearchParamsSerializer = createSerializer(
  outcomesSearchParamsParser,
);

export type OutcomesSearchParams = inferParserType<
  typeof outcomesSearchParamsParser
>;

/** Builds a URL for the search page listing both kinds (All). */
export const outcomesUrl = (values: Partial<OutcomesSearchParams>) =>
  outcomesSearchParamsSerializer(outcomesPath, values);

type SingleValue<P, K extends keyof P> =
  NonNullable<P[K]> extends (infer V)[] ? V : NonNullable<P[K]>;

export const addParamValue = <P extends object, const K extends keyof P>(
  params: P,
  key: K,
  value: SingleValue<P, K>,
): P => {
  const currentValue = params[key];
  if (Array.isArray(currentValue)) {
    return { ...params, [key]: [...currentValue, value] };
  }
  return { ...params, [key]: [value] };
};

export const deleteParamValue = <P extends object, const K extends keyof P>(
  params: P,
  key: K,
  value?: SingleValue<P, K>,
): P => {
  if (value === undefined) {
    return {
      ...params,
      [key]: null,
    };
  }
  if (params[key] === value) {
    return {
      ...params,
      [key]: null,
    };
  }
  if (Array.isArray(params[key])) {
    return {
      ...params,
      [key]: params[key].filter((v) => v !== value),
    };
  }
  return params;
};
