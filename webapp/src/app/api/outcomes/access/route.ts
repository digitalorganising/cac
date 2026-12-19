import { NextRequest } from "next/server";
import { createLoader } from "nuqs/server";
import { API_PAGE_SIZE, outcomesEnvelope } from "@/lib/api/envelope";
import { accessParamsToOptions, getAccessOutcomes } from "@/lib/queries/access";
import { accessSearchParamsParser } from "@/lib/search-params";

const loadParams = createLoader(accessSearchParamsParser);

export async function GET(request: NextRequest) {
  const params = loadParams(request.nextUrl.searchParams);
  const outcomes = await getAccessOutcomes(
    accessParamsToOptions(API_PAGE_SIZE, params),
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
