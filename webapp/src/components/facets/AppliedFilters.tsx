import { Cross2Icon } from "@radix-ui/react-icons";
import Link from "next/link";
import React from "react";
import { Entries } from "type-fest";
import { formatSecondsDuration } from "@/lib/duration";
import { Bucket } from "@/lib/queries/facets";
import { RecognitionSearchParams, deleteParamValue } from "@/lib/search-params";
import { filterLabels, humanizeDate } from "./common";

type FilterValue = string | Date | number;

export type FilterEntries<P extends object = RecognitionSearchParams> = Record<
  keyof P,
  { value: FilterValue; label?: string }[]
>;

/** Builds a URL on the current search page from (a subset of) its params. */
export type UrlBuilder<P extends object> = (values: Partial<P>) => string;

const renderValue = (
  value?: FilterValue,
  key?: PropertyKey,
): string | undefined => {
  // TODO: make this less terrible; renderers for each key
  if (key === "durations.overall.from" || key === "durations.overall.to") {
    return formatSecondsDuration(value as number);
  }
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return humanizeDate(value);
  }
  if (typeof value === "number") {
    return value.toString();
  }
  return value;
};

type AppliedFiltersProps<P extends object> = {
  filterEntries: FilterEntries<P>;
  params: P & { query?: string | null };
  url: UrlBuilder<P>;
};

export async function AppliedLabelledFilters<P extends object>({
  filterEntries,
  facetsPromise,
  ...props
}: AppliedFiltersProps<P> & {
  facetsPromise: Promise<{ multiSelect: Partial<Record<string, Bucket[]>> }>;
}) {
  const facets = await facetsPromise;
  const filterEntriesWithLabels = Object.fromEntries(
    (Object.entries(filterEntries) as Entries<FilterEntries>).map(
      ([key, entries]) => [
        key,
        entries.map((entry) => ({
          ...entry,
          label: (facets.multiSelect[key] ?? []).find(
            (f) => f.value === entry.value,
          )?.label,
        })),
      ],
    ),
  ) as FilterEntries<P>;
  return <AppliedFilters filterEntries={filterEntriesWithLabels} {...props} />;
}

export default function AppliedFilters<P extends object>({
  filterEntries,
  params,
  url,
}: AppliedFiltersProps<P>) {
  const nAppliedFilters = Object.values(filterEntries).flat().length;
  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {(Object.entries(filterEntries) as Entries<FilterEntries>).flatMap(
        ([key, entries]) =>
          entries.map(({ value, label }) => (
            <Link
              key={`filter-${key}-${value}`}
              href={url(
                deleteParamValue(
                  params as RecognitionSearchParams,
                  key,
                  value as never,
                ) as Partial<P>,
              )}
              className="flex gap-x-2 items-center bg-slate-100 rounded-md px-3 py-2 border border-slate-200 group"
            >
              <span className="text-sm text-nowrap">
                <strong className="font-semibold">{filterLabels[key]}</strong>:{" "}
                <span className="no-underline group-hover:underline">
                  {label ?? renderValue(value, key)}
                </span>
              </span>
              <Cross2Icon className="size-3 text-slate-500 group-hover:text-slate-700" />
            </Link>
          )),
      )}
      {nAppliedFilters > 1 ? (
        <Link
          href={url({ query: params.query } as unknown as Partial<P>)}
          className="flex gap-x-2 items-center bg-transparent rounded-md px-3 py-2 border border-slate-200 group"
        >
          <span className="text-sm text-nowrap group-hover:underline font-semibold">
            Clear all filters
          </span>
          <Cross2Icon className="size-3 text-slate-500 group-hover:text-slate-700" />
        </Link>
      ) : null}
    </div>
  );
}
