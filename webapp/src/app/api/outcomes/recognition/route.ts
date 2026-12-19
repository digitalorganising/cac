import { NextRequest } from "next/server";
import { createLoader } from "nuqs/server";
import { API_PAGE_SIZE, outcomesEnvelope } from "@/lib/api/envelope";
import { getRecognitionOutcomes } from "@/lib/queries/recognition";
import { recognitionParamsToOptions } from "@/lib/queries/util";
import { recognitionSearchParamsParser } from "@/lib/search-params";

const loadParams = createLoader(recognitionSearchParamsParser);

export async function GET(request: NextRequest) {
  const params = loadParams(request.nextUrl.searchParams);
  const outcomes = await getRecognitionOutcomes(
    recognitionParamsToOptions(API_PAGE_SIZE, params),
    params.debug,
  );
  return Response.json(
    outcomesEnvelope({
      url: request.nextUrl,
      page: params.page,
      total: outcomes.size,
      items: outcomes.docs,
    }),
  );
}
