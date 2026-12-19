import { NextRequest } from "next/server";
import { createLoader } from "nuqs/server";
import { API_PAGE_SIZE, outcomesEnvelope } from "@/lib/api/envelope";
import {
  outcomesParamsError,
  outcomesParamsToOptions,
} from "@/lib/api/outcomes-params";
import { getOutcomes } from "@/lib/queries/outcomes";
import { outcomesSearchParamsParser } from "@/lib/search-params";

const loadParams = createLoader(outcomesSearchParamsParser);

/** Recognition and access outcomes together; only the params both kinds share. */
export async function GET(request: NextRequest) {
  const error = outcomesParamsError(request.nextUrl.searchParams);
  if (error) {
    return Response.json({ error }, { status: 400 });
  }
  const params = loadParams(request.nextUrl.searchParams);
  const outcomes = await getOutcomes(
    outcomesParamsToOptions(API_PAGE_SIZE, params),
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
