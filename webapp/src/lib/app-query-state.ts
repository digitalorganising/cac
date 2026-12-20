import { useTopLoader } from "nextjs-toploader";
import {
  Options,
  SingleParserBuilder,
  UseQueryStateReturn,
  useQueryState,
} from "nuqs";
import { useEffect, useTransition } from "react";
import {
  RecognitionSearchParams,
  recognitionSearchParamsParser,
} from "./search-params";

type AppSearchParamsParser = typeof recognitionSearchParamsParser;

type DefaultValue<K extends keyof AppSearchParamsParser> =
  AppSearchParamsParser[K] extends {
    defaultValue: NonNullable<RecognitionSearchParams[K]>;
  }
    ? NonNullable<RecognitionSearchParams[K]>
    : undefined;

const opts: Options = {
  shallow: false,
  scroll: true,
};

/** Options that make a query param change navigate, showing the top loader meanwhile. */
const useNavigatingOptions = (): Options => {
  const loader = useTopLoader();
  const [isLoading, startTransition] = useTransition();

  useEffect(() => {
    if (isLoading) {
      loader.start();
    } else {
      loader.done();
    }
  }, [isLoading]);

  return { startTransition, ...opts };
};

/** A recognition search param, parsed as the recognition page parses it. */
export const useAppQueryState = <const K extends keyof AppSearchParamsParser>(
  key: K,
): UseQueryStateReturn<RecognitionSearchParams[K], DefaultValue<K>> => {
  const options = useNavigatingOptions();
  return useQueryState(
    key,
    recognitionSearchParamsParser[key].withOptions(options),
  ) as UseQueryStateReturn<RecognitionSearchParams[K], DefaultValue<K>>;
};

/** Any query param, with its own parser, whose changes navigate like useAppQueryState's. */
export const useNavigatingQueryState = <T extends NonNullable<unknown>>(
  key: string,
  parser: SingleParserBuilder<T>,
): UseQueryStateReturn<T, undefined> => {
  const options = useNavigatingOptions();
  return useQueryState(key, parser.withOptions(options));
};
