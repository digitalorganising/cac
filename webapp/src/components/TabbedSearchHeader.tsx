"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  type OutcomeTab,
  type SharedSearchParams,
  outcomeTabs,
  tabUrl,
} from "@/lib/outcome-tabs";
import { accessPath, recognitionPath } from "@/lib/search-params";
import SearchHeader from "./SearchHeader";
import { useOutcomeCounts } from "./search/OutcomeCounts";
import OutcomeTabs from "./search/OutcomeTabs";

const tabOfPath = (pathname: string): OutcomeTab | undefined =>
  pathname === "/"
    ? "all"
    : pathname === recognitionPath
      ? "recognition"
      : pathname === accessPath
        ? "access"
        : undefined;

const hrefsFor = (params: Partial<SharedSearchParams>) =>
  Object.fromEntries(outcomeTabs.map((t) => [t, tabUrl(t, params)])) as Record<
    OutcomeTab,
    string
  >;

/** The tabs, with links that keep the current search and the last reported counts. */
function TabsWithSearch({ tab }: { tab: OutcomeTab }) {
  const searchParams = useSearchParams();
  const { counts, stale } = useOutcomeCounts(searchParams);
  const hrefs = hrefsFor({
    query: searchParams.get("query"),
    "parties.unions": searchParams.getAll("parties.unions"),
    "parties.employer": searchParams.getAll("parties.employer"),
    "parties.employer.name": searchParams.getAll("parties.employer.name"),
    reference: searchParams.get("reference"),
  });
  return (
    <OutcomeTabs active={tab} hrefs={hrefs} counts={counts} stale={stale} />
  );
}

/**
 * The search header with tabs for the page at the current path. The search layout renders
 * it once for all three tabs, so it stays mounted when switching between them; the root
 * loading state uses it too (with no counts reported there).
 */
export default function TabbedSearchHeader() {
  const tab = tabOfPath(usePathname());
  return (
    <SearchHeader
      tab={tab}
      tabs={
        tab ? (
          <Suspense
            fallback={<OutcomeTabs active={tab} hrefs={hrefsFor({})} />}
          >
            <TabsWithSearch tab={tab} />
          </Suspense>
        ) : null
      }
    />
  );
}
