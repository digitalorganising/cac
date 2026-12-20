import { RecognitionFacets } from "@/lib/queries/recognition";
import {
  recognitionSearchParamsCache,
  recognitionUrl,
} from "@/lib/search-params";
import DesktopControls, { DesktopControlsFallback } from "./DesktopControls";
import FacetingLayout from "./FacetingLayout";
import MobileControls from "./MobileControls";

type Props = {
  /** The page's facets request, which also gives its tab counts. */
  facetsPromise: Promise<RecognitionFacets>;
};

export default function RecognitionFacetingControls({ facetsPromise }: Props) {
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
