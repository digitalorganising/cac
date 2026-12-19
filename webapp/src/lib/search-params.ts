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

// Shared parser definitions: every case type's params are built from these.

const sortKeys = [
  "relevance",
  "lastEvent",
  "applicationDate",
  "concludedDate",
  "bargainingUnitSize",
] as const;
const sortOrders = ["asc", "desc"] as const;

export type SortKey = (typeof sortKeys)[number];
export type SortOrder = (typeof sortOrders)[number];

const sortPermutationsOf = <const K extends SortKey>(keys: readonly K[]) =>
  keys.flatMap((key) =>
    sortOrders.map((order): `${K}-${SortOrder}` => `${key}-${order}`),
  );
const sortPermutations = sortPermutationsOf(sortKeys);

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

const sharedParsers = {
  query: parseAsString,
  page: parseAsInteger.withDefault(1),
  "parties.unions": parseAsUniqueArrayOf(parseAsString),
  "parties.employer": parseAsUniqueArrayOf(parseAsString),
  reference: parseAsString,
  debug: parseAsBoolean.withDefault(false),
};

export const recognitionSearchParamsParser = {
  query: sharedParsers.query,
  page: sharedParsers.page,
  sort: parseAsStringLiteral(sortPermutations).withDefault("relevance-desc"),
  "parties.unions": sharedParsers["parties.unions"],
  "parties.employer": sharedParsers["parties.employer"],
  reference: sharedParsers.reference,
  state: parseAsUniqueArrayOf(parseAsStringLiteral(recognitionStates)),
  "bargainingUnit.size.from": parseAsInteger,
  "bargainingUnit.size.to": parseAsInteger,
  "durations.overall.from": parseAsInteger,
  "durations.overall.to": parseAsInteger,
  "events.type": parseAsUniqueArrayOf(
    parseAsStringLiteral(recognitionEventTypes),
  ),
  "company.type": parseAsUniqueArrayOf(parseAsString),
  "company.sics.section": parseAsUniqueArrayOf(parseAsString),
  "company.sics.code": parseAsUniqueArrayOf(parseAsString),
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

/** Builds a URL for the recognition outcomes search page. */
export const recognitionUrl = (values: Partial<RecognitionSearchParams>) =>
  recognitionSearchParamsSerializer("/", values);

// Access cases (/access). Sort keys are a subset of the recognition ones, so the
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

export const accessPath = "/access";

/** Builds a URL for the access search page. */
export const accessUrl = (values: Partial<AccessSearchParams>) =>
  accessSearchParamsSerializer(accessPath, values);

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
