import { GetFacetsOptions, getFacets } from "@/lib/queries/facets";
import { appSearchParamsCache, appUrl } from "@/lib/search-params";
import DesktopControls, { DesktopControlsFallback } from "./DesktopControls";
import FacetingLayout from "./FacetingLayout";
import MobileControls from "./MobileControls";

type Props = {
  options: GetFacetsOptions;
};

export default function FacetingControls({ options }: Props) {
  const facetsPromise = getFacets(options, appSearchParamsCache.get("debug"));
  return (
    <FacetingLayout
      params={appSearchParamsCache.all()}
      url={appUrl}
      facetsPromise={facetsPromise}
      desktop={<DesktopControls facetsPromise={facetsPromise} />}
      desktopFallback={<DesktopControlsFallback />}
      mobile={<MobileControls facetsPromise={facetsPromise} />}
    />
  );
}
