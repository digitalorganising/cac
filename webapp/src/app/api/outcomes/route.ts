import { NextRequest } from "next/server";
import { createLoader } from "nuqs/server";
import { getRecognitionOutcomes } from "@/lib/queries/recognition";
import { recognitionParamsToOptions } from "@/lib/queries/util";
import { recognitionSearchParamsParser } from "@/lib/search-params";

const loadParams = createLoader(recognitionSearchParamsParser);

export async function GET(request: NextRequest) {
  const searchParams = loadParams(request.nextUrl.searchParams);
  const options = recognitionParamsToOptions(15, searchParams);
  const outcomes = await getRecognitionOutcomes(options, searchParams.debug);

  const currentPage = searchParams.page || 1;
  const totalPages = Math.ceil(outcomes.size / 15);

  const pageLink = (n: number) =>
    `${request.nextUrl.origin}/api/outcomes?${new URLSearchParams({
      ...Object.fromEntries(request.nextUrl.searchParams),
      page: String(n),
    })}`;

  const links = {
    nextPage: currentPage < totalPages ? pageLink(currentPage + 1) : undefined,
    previousPage: currentPage > 1 ? pageLink(currentPage - 1) : undefined,
  };

  return Response.json({
    totalResults: outcomes.size,
    ...links,
    outcomes: outcomes.docs,
  });
}
