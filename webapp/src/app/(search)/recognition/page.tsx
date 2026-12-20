import { SearchParams } from "nuqs/server";
import { Suspense } from "react";
import { RecognitionFacetingControls } from "@/components/facets";
import RecognitionCard from "@/components/recognition-card/RecognitionCard";
import { ReportOutcomeCounts } from "@/components/search/OutcomeCounts";
import OutcomePagination from "@/components/search/OutcomePagination";
import ResultListControls from "@/components/search/ResultListControls";
import ResultsSkeleton from "@/components/search/ResultsSkeleton";
import { recognitionHrefs } from "@/lib/outcome-hrefs";
import {
  RECOGNITION_PAGE_SIZE,
  getRecognitionFacets,
  getRecognitionOutcomes,
} from "@/lib/queries/recognition";
import { recognitionParamsToOptions } from "@/lib/queries/util";
import {
  recognitionSearchParamsCache,
  recognitionUrl,
} from "@/lib/search-params";
import { RecognitionOutcome } from "@/lib/types";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await recognitionSearchParamsCache.parse(searchParams);
  if (!!params.reference) {
    const options = recognitionParamsToOptions(RECOGNITION_PAGE_SIZE, params);
    const outcomes = await getRecognitionOutcomes(options, params.debug);
    if (outcomes.size === 1) {
      return {
        title: outcomes.docs[0].title,
        openGraph: {
          title: outcomes.docs[0].title,
        },
      };
    }
  }
  return { title: params.query || "Recognition outcomes" };
}

export default function Recognition({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // searchParams are read below a Suspense boundary, so links to this page share one prefetched shell.
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <RecognitionResults searchParams={searchParams} />
    </Suspense>
  );
}

async function RecognitionResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await recognitionSearchParamsCache.parse(searchParams);
  const options = recognitionParamsToOptions(RECOGNITION_PAGE_SIZE, params);
  const outcomes = getRecognitionOutcomes(options, params.debug);
  const facets = getRecognitionFacets(options, params.debug);
  return (
    <>
      <Suspense>
        <ReportOutcomeCounts counts={facets.then(({ counts }) => counts)} />
      </Suspense>
      <RecognitionFacetingControls facetsPromise={facets} />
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
  outcomes: Promise<{ size: number; docs: RecognitionOutcome[] }>;
  hasQuery: boolean;
  page: number;
  debug: boolean;
}) {
  const { size, docs } = await outcomes;
  const params = recognitionSearchParamsCache.all();
  const pageUrl = (n: number) => recognitionUrl({ ...params, page: n });
  const hrefs = recognitionHrefs(params);
  return (
    <>
      <ResultListControls nResults={size} hasQuery={hasQuery}>
        <OutcomePagination
          className="hidden md:block"
          totalPages={Math.ceil(size / RECOGNITION_PAGE_SIZE)}
          page={page}
          pageUrl={pageUrl}
        />
      </ResultListControls>
      <section className="container space-y-4 xs:space-y-5 sm:space-y-6 my-3 px-0">
        {docs.map((outcome) => (
          <RecognitionCard
            key={outcome.reference}
            outcome={outcome}
            hrefs={hrefs}
            showDebugView={debug}
          />
        ))}
        {docs.length === 0 && (
          <div className="text-center text-gray-500 py-8">
            No outcomes found for your search.
          </div>
        )}
      </section>
      <div className="flex justify-center md:justify-end">
        <OutcomePagination
          totalPages={Math.ceil(size / RECOGNITION_PAGE_SIZE)}
          page={page}
          pageUrl={pageUrl}
        />
      </div>
    </>
  );
}
