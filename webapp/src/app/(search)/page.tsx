import { SearchParams } from "nuqs/server";
import { Suspense } from "react";
import { OutcomesFacetingControls } from "@/components/facets";
import AccessCard from "@/components/outcome-card/AccessCard";
import RecognitionCard from "@/components/recognition-card/RecognitionCard";
import { ReportOutcomeCounts } from "@/components/search/OutcomeCounts";
import OutcomePagination from "@/components/search/OutcomePagination";
import ResultListControls, {
  SortOption,
} from "@/components/search/ResultListControls";
import ResultsSkeleton from "@/components/search/ResultsSkeleton";
import { outcomesParamsToOptions } from "@/lib/api/outcomes-params";
import { outcomesHrefs } from "@/lib/outcome-hrefs";
import { getOutcomes, getOutcomesFacets } from "@/lib/queries/outcomes";
import {
  OutcomesSearchParams,
  outcomesSearchParamsCache,
  outcomesUrl,
} from "@/lib/search-params";
import { Outcome } from "@/lib/types";

const OUTCOMES_PAGE_SIZE = 15;

const sortOptions: (SortOption & { value: OutcomesSearchParams["sort"] })[] = [
  { value: "relevance-desc", label: "Relevance" },
  { value: "lastEvent-desc", label: "Last updated (newest to oldest)" },
  { value: "lastEvent-asc", label: "Last updated (oldest to newest)" },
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
}) {
  const params = await outcomesSearchParamsCache.parse(searchParams);
  if (params.reference) {
    const outcomes = await getOutcomes(
      outcomesParamsToOptions(OUTCOMES_PAGE_SIZE, params),
      params.debug,
    );
    if (outcomes.size === 1) {
      return {
        title: outcomes.docs[0].title,
        openGraph: { title: outcomes.docs[0].title },
      };
    }
  }
  if (params.query) {
    return { title: params.query };
  }
}

/** All: recognition and access outcomes together. */
export default function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // searchParams are read below a Suspense boundary, so links to this page share one prefetched shell.
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <HomeResults searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await outcomesSearchParamsCache.parse(searchParams);
  const options = outcomesParamsToOptions(OUTCOMES_PAGE_SIZE, params);
  const outcomes = getOutcomes(options, params.debug);
  const facets = getOutcomesFacets(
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
      <OutcomesFacetingControls facetsPromise={facets} />
      <OutcomesResults
        outcomes={outcomes}
        hasQuery={params.query !== null}
        page={params.page}
        debug={params.debug}
      />
    </>
  );
}

async function OutcomesResults({
  outcomes,
  hasQuery,
  page,
  debug,
}: {
  outcomes: Promise<{ size: number; docs: Outcome[] }>;
  hasQuery: boolean;
  page: number;
  debug: boolean;
}) {
  const { size, docs } = await outcomes;
  const params = outcomesSearchParamsCache.all();
  const pageUrl = (n: number) => outcomesUrl({ ...params, page: n });
  const totalPages = Math.ceil(size / OUTCOMES_PAGE_SIZE);
  const hrefs = outcomesHrefs(params);
  return (
    <>
      <ResultListControls
        nResults={size}
        hasQuery={hasQuery}
        sortOptions={sortOptions}
        defaultSortLabel="Last updated (newest to oldest)"
      >
        <OutcomePagination
          className="hidden md:block"
          totalPages={totalPages}
          page={page}
          pageUrl={pageUrl}
        />
      </ResultListControls>
      <section className="container space-y-4 xs:space-y-5 sm:space-y-6 my-3 px-0">
        {docs.map((outcome) =>
          outcome.outcomeType === "recognition" ? (
            <RecognitionCard
              key={`recognition:${outcome.reference}`}
              outcome={outcome}
              hrefs={hrefs}
              badge="recognition"
              showDebugView={debug}
            />
          ) : (
            <AccessCard
              key={`access:${outcome.reference}`}
              outcome={outcome}
              hrefs={hrefs}
              badge="access"
              showDebugView={debug}
            />
          ),
        )}
        {docs.length === 0 && (
          <div className="text-center text-gray-500 py-8">
            No outcomes found for your search.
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
