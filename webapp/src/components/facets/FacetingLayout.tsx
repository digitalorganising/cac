import { ReactNode, Suspense } from "react";
import { Bucket } from "@/lib/queries/facets";
import { arr } from "@/lib/utils";
import AppliedFilters, {
  AppliedLabelledFilters,
  type FilterEntries,
  type UrlBuilder,
} from "./AppliedFilters";
import MobileDialog from "./MobileDialog";
import { filterLabels } from "./common";

type Props<P extends object> = {
  /** The current page's parsed search params. */
  params: P & { query?: string | null };
  url: UrlBuilder<P>;
  /** Used to label applied filters with facet labels. */
  facetsPromise: Promise<{ multiSelect: Partial<Record<string, Bucket[]>> }>;
  desktop: ReactNode;
  desktopFallback: ReactNode;
  mobile: ReactNode;
};

/**
 * Applied filters plus the desktop and mobile filter controls. Shared by both kinds of outcome;
 * each supplies its own controls and URL builder.
 */
export default function FacetingLayout<P extends object>({
  params,
  url,
  facetsPromise,
  desktop,
  desktopFallback,
  mobile,
}: Props<P>) {
  const appliedFilters = Object.fromEntries(
    Object.entries(params)
      .filter((kv) => kv[0] in filterLabels && kv[1] !== null)
      .map(([key, value]) => [key, arr(value).map((v) => ({ value: v }))]),
  ) as FilterEntries<P>;
  const reference = (appliedFilters as Record<string, { value: string }[]>)[
    "reference"
  ];
  return (
    <>
      <div className="mb-4 space-y-2 hidden sm:block">
        <Suspense
          fallback={
            <AppliedFilters
              filterEntries={appliedFilters}
              params={params}
              url={url}
            />
          }
        >
          <AppliedLabelledFilters
            filterEntries={appliedFilters}
            facetsPromise={facetsPromise}
            params={params}
            url={url}
          />
        </Suspense>
        <div className="flex flex-wrap items-center justify-start gap-x-3 xl:gap-x-4 gap-y-3 pb-4">
          <Suspense fallback={desktopFallback}>{desktop}</Suspense>
        </div>
      </div>
      <div className="sm:hidden">
        <MobileDialog
          nAppliedFilters={Object.values(appliedFilters).flat().length}
          reference={reference}
          clearAllHref={url({ query: params.query } as unknown as Partial<P>)}
          clearReferenceHref={url({ ...params, reference: null })}
        >
          {mobile}
        </MobileDialog>
      </div>
    </>
  );
}
