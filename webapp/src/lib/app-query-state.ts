import { useTopLoader } from "nextjs-toploader";
import { Options, UseQueryStateReturn, useQueryState } from "nuqs";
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

export const useAppQueryState = <const K extends keyof AppSearchParamsParser>(
  key: K,
): UseQueryStateReturn<RecognitionSearchParams[K], DefaultValue<K>> => {
  const loader = useTopLoader();
  const [isLoading, startTransition] = useTransition();
  const qs = useQueryState(
    key,
    recognitionSearchParamsParser[key].withOptions({
      startTransition,
      ...opts,
    }),
  ) as UseQueryStateReturn<RecognitionSearchParams[K], DefaultValue<K>>;

  useEffect(() => {
    if (isLoading) {
      loader.start();
    } else {
      loader.done();
    }
  }, [isLoading]);

  return qs;
};
