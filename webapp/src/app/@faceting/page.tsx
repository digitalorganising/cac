import { SearchParams } from "nuqs/server";
import { RecognitionFacetingControls } from "@/components/facets";
import { RECOGNITION_PAGE_SIZE } from "@/lib/queries/recognition";
import { recognitionParamsToOptions } from "@/lib/queries/util";
import { recognitionSearchParamsCache } from "@/lib/search-params";

export default async function DefaultFaceting({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await recognitionSearchParamsCache.parse(searchParams);
  const options = recognitionParamsToOptions(RECOGNITION_PAGE_SIZE, params);
  return <RecognitionFacetingControls options={options} />;
}
