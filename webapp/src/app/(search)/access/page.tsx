import type { Metadata } from "next";
import { SearchParams } from "nuqs/server";
import { Suspense } from "react";
import { AccessFacetingControls } from "@/components/facets";
import AccessCard from "@/components/outcome-card/AccessCard";
import { ReportOutcomeCounts } from "@/components/search/OutcomeCounts";
import OutcomePagination from "@/components/search/OutcomePagination";
import ResultListControls, {
  SortOption,
} from "@/components/search/ResultListControls";
import ResultsSkeleton from "@/components/search/ResultsSkeleton";
import { accessHrefs } from "@/lib/outcome-hrefs";
import {
  ACCESS_PAGE_SIZE,
  accessParamsToOptions,
  getAccessFacets,
  getAccessOutcomes,
} from "@/lib/queries/access";
import {
  AccessSearchParams,
  accessSearchParamsCache,
  accessUrl,
} from "@/lib/search-params";
import { AccessOutcome } from "@/lib/types";

const sortOptions: (SortOption & {
  value: AccessSearchParams["sort"];
})[] = [
  { value: "relevance-desc", label: "Relevance" },
  {
    value: "applicationDate-desc",
    label: "Application date (newest to oldest)",
  },
  {
    value: "applicationDate-asc",
    label: "Application date (oldest to newest)",
  },
];

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const params = await accessSearchParamsCache.parse(searchParams);
  if (params.reference) {
    const options = accessParamsToOptions(ACCESS_PAGE_SIZE, params);
    const outcomes = await getAccessOutcomes(options, params.debug);
    if (outcomes.size === 1) {
      return {
        title: outcomes.docs[0].title,
        openGraph: { title: outcomes.docs[0].title },
      };
    }
  }
  return { title: params.query || "Access" };
}

export default function Access({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // searchParams are read below a Suspense boundary, so links to this page share one prefetched shell.
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <AccessPageResults searchParams={searchParams} />
    </Suspense>
  );
}

async function AccessPageResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await accessSearchParamsCache.parse(searchParams);
  const options = accessParamsToOptions(ACCESS_PAGE_SIZE, params);
  const outcomes = getAccessOutcomes(options, params.debug);
  const facets = getAccessFacets(
    {
      query: options.query,
      "parties.unions": options["parties.unions"],
      "parties.employer": options["parties.employer"],
      "parties.employer.name": options["parties.employer.name"],
      reference: options.reference,
    },
    params.debug,
  );
  return (
    <>
      <Suspense>
        <ReportOutcomeCounts counts={facets.then(({ counts }) => counts)} />
      </Suspense>
      <AccessFacetingControls facetsPromise={facets} />
      <AccessResults
        outcomes={outcomes}
        hasQuery={params.query !== null}
        page={params.page}
        debug={params.debug}
      />
    </>
  );
}

async function AccessResults({
  outcomes,
  hasQuery,
  page,
  debug,
}: {
  outcomes: Promise<{ size: number; docs: AccessOutcome[] }>;
  hasQuery: boolean;
  page: number;
  debug: boolean;
}) {
  const { size, docs } = await outcomes;
  const params = accessSearchParamsCache.all();
  const pageUrl = (n: number) => accessUrl({ ...params, page: n });
  const totalPages = Math.ceil(size / ACCESS_PAGE_SIZE);
  const hrefs = accessHrefs(params);
  return (
    <>
      <ResultListControls
        nResults={size}
        hasQuery={hasQuery}
        sortOptions={sortOptions}
        defaultSortLabel="Application date (newest to oldest)"
      >
        <OutcomePagination
          className="hidden md:block"
          totalPages={totalPages}
          page={page}
          pageUrl={pageUrl}
        />
      </ResultListControls>
      <section className="container space-y-4 xs:space-y-5 sm:space-y-6 my-3 px-0">
        {docs.map((outcome) => (
          <AccessCard
            key={outcome.reference}
            outcome={outcome}
            hrefs={hrefs}
            showDebugView={debug}
          />
        ))}
        {docs.length === 0 && (
          <div className="text-center text-gray-500 py-8">
            No access outcomes found for your search.
          </div>
        )}
      </section>
      <div className="flex justify-center md:justify-end">
        <OutcomePagination
          totalPages={totalPages}
          page={page}
          pageUrl={pageUrl}
        />
      </div>
    </>
  );
}
