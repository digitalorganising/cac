import {
  RecognitionSearchParams,
  RecognitionSortKey,
  SortOrder,
} from "../search-params";
import { GetRecognitionOutcomesOptions } from "./recognition";

export const recognitionParamsToOptions = (
  pageSize: number,
  params: RecognitionSearchParams,
): GetRecognitionOutcomesOptions => {
  const [sortKey, sortOrder]: [
    RecognitionSortKey | undefined,
    SortOrder | undefined,
  ] = (params.sort?.split("-") as [RecognitionSortKey, SortOrder]) ?? [
    undefined,
    undefined,
  ];
  return {
    from: (params.page - 1) * pageSize,
    size: pageSize,
    query: params.query ?? undefined,
    "parties.unions": params["parties.unions"],
    "parties.employer": params["parties.employer"],
    "parties.employer.name": params["parties.employer.name"],
    reference: params.reference ? [params.reference] : undefined,
    state: params.state,
    "events.type": params["events.type"],
    "parties.employer.type": params["parties.employer.type"],
    "parties.employer.sics.section": params["parties.employer.sics.section"],
    "parties.employer.sics.code": params["parties.employer.sics.code"],
    "events.date.from": params["events.date.from"]?.toISOString() ?? undefined,
    "events.date.to": params["events.date.to"]?.toISOString() ?? undefined,
    "bargainingUnit.size.from": params["bargainingUnit.size.from"] ?? undefined,
    "bargainingUnit.size.to": params["bargainingUnit.size.to"] ?? undefined,
    "durations.overall.from": params["durations.overall.from"] ?? undefined,
    "durations.overall.to": params["durations.overall.to"] ?? undefined,
    sortKey,
    sortOrder,
  };
};
