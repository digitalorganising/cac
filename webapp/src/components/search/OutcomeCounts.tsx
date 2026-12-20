"use client";

import { useSearchParams } from "next/navigation";
import {
  ReactNode,
  createContext,
  use,
  useContext,
  useEffect,
  useState,
} from "react";
import type { OutcomeCounts } from "@/lib/queries/common";

/** Params that don't change the counts: the same search on another page or sort counts the same. */
const ignoredParams = new Set(["page", "sort", "debug"]);

/** Identifies the search the counts belong to, whichever tab shows it. */
const countsKeyOf = (params: URLSearchParams) =>
  [...params.entries()]
    .filter(([key]) => !ignoredParams.has(key))
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("&");

type Reported = { key: string; counts: OutcomeCounts };

const CountsContext = createContext<{
  reported: Reported | null;
  report: (reported: Reported) => void;
}>({ reported: null, report: () => {} });

/**
 * Holds the last counts a search page reported, so the tabs (in the search layout, which
 * stays mounted across tabs) keep showing them while the next page loads.
 */
export function OutcomeCountsProvider({ children }: { children: ReactNode }) {
  const [reported, report] = useState<Reported | null>(null);
  return <CountsContext value={{ reported, report }}>{children}</CountsContext>;
}

/** Rendered by each search page (in Suspense) to hand its tab counts to the header. */
export function ReportOutcomeCounts({
  counts,
}: {
  counts: Promise<OutcomeCounts>;
}) {
  const resolved = use(counts);
  const key = countsKeyOf(useSearchParams());
  const { report } = useContext(CountsContext);
  useEffect(() => {
    report({ key, counts: resolved });
  }, [key, resolved, report]);
  return null;
}

/**
 * The last reported counts, and whether they're for an earlier search (shown dimmed until
 * the current page reports its own).
 */
export function useOutcomeCounts(params: URLSearchParams) {
  const { reported } = useContext(CountsContext);
  return reported
    ? { counts: reported.counts, stale: reported.key !== countsKeyOf(params) }
    : { counts: undefined, stale: false };
}
