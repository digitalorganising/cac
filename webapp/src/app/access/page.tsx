import type { Metadata } from "next";
import { SearchParams } from "nuqs/server";
import { AccessFacetingControls } from "@/components/facets";
import AccessCard from "@/components/outcome-card/AccessCard";
import OutcomePagination from "@/components/search/OutcomePagination";
import ResultListControls, {
  SortOption,
} from "@/components/search/ResultListControls";
import {
  ACCESS_PAGE_SIZE,
  accessParamsToOptions,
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
    const cases = await getAccessOutcomes(options, params.debug);
    if (cases.size === 1) {
      return {
        title: cases.docs[0].title,
        openGraph: { title: cases.docs[0].title },
      };
    }
  }
  return { title: params.query || "Access" };
}

export default async function Access({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await accessSearchParamsCache.parse(searchParams);
  const options = accessParamsToOptions(ACCESS_PAGE_SIZE, params);
  const cases = getAccessOutcomes(options, params.debug);
  return (
    <>
      <AccessFacetingControls options={options} />
      <AccessResults
        cases={cases}
        hasQuery={params.query !== null}
        page={params.page}
        debug={params.debug}
      />
    </>
  );
}

async function AccessResults({
  cases,
  hasQuery,
  page,
  debug,
}: {
  cases: Promise<{ size: number; docs: AccessOutcome[] }>;
  hasQuery: boolean;
  page: number;
  debug: boolean;
}) {
  const { size, docs } = await cases;
  const params = accessSearchParamsCache.all();
  const pageUrl = (n: number) => accessUrl({ ...params, page: n });
  const totalPages = Math.ceil(size / ACCESS_PAGE_SIZE);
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
        {docs.map((accessCase) => (
          <AccessCard
            key={accessCase.reference}
            accessCase={accessCase}
            showDebugView={debug}
          />
        ))}
        {docs.length === 0 && (
          <div className="text-center text-gray-500 py-8">
            No access cases found for your search.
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
