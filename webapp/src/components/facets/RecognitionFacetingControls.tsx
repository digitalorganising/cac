import {
  GetRecognitionFacetsOptions,
  getRecognitionFacets,
} from "@/lib/queries/recognition";
import {
  recognitionSearchParamsCache,
  recognitionUrl,
} from "@/lib/search-params";
import DesktopControls, { DesktopControlsFallback } from "./DesktopControls";
import FacetingLayout from "./FacetingLayout";
import MobileControls from "./MobileControls";

type Props = {
  options: GetRecognitionFacetsOptions;
};

export default function RecognitionFacetingControls({ options }: Props) {
  const facetsPromise = getRecognitionFacets(
    options,
    recognitionSearchParamsCache.get("debug"),
  );
  return (
    <FacetingLayout
      params={recognitionSearchParamsCache.all()}
      url={recognitionUrl}
      facetsPromise={facetsPromise}
      desktop={<DesktopControls facetsPromise={facetsPromise} />}
      desktopFallback={<DesktopControlsFallback />}
      mobile={<MobileControls facetsPromise={facetsPromise} />}
    />
  );
}
