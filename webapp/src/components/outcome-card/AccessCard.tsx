import { getAccessState } from "@/lib/access";
import {
  accessSearchParamsCache,
  accessUrl,
  addParamValue,
} from "@/lib/search-params";
import { AccessOutcome } from "@/lib/types";
import {
  FilterLink,
  OutcomeCard,
  OutcomeDetails,
  StateBadge,
  UnionLinks,
} from "./OutcomeCard";

type Props = {
  accessCase: AccessOutcome;
  showDebugView?: boolean;
};

export default function AccessCard({
  accessCase,
  showDebugView = false,
}: Props) {
  const params = accessSearchParamsCache.all();
  return (
    <OutcomeCard
      title={accessCase.title}
      titleHref={accessUrl({ reference: accessCase.reference })}
      cacUrl={accessCase.cacUrl}
      cacLinkLabel="View this case on gov.uk"
      lastUpdated={accessCase.lastUpdated}
      timelineId={accessCase.reference}
      events={accessCase.events}
      debugData={showDebugView ? accessCase : undefined}
      details={
        <OutcomeDetails className="md:w-1/2">
          <dt>Status</dt>
          <dd className="whitespace-nowrap">
            <StateBadge state={getAccessState()} />
          </dd>

          <dt>Union</dt>
          <dd>
            <UnionLinks
              unions={accessCase.parties.unions}
              hrefFor={(union) =>
                accessUrl(addParamValue(params, "parties.unions", union))
              }
            />
          </dd>

          <dt>Employer</dt>
          <dd>
            <FilterLink
              href={accessUrl(
                addParamValue(
                  params,
                  "parties.employer",
                  accessCase.parties.employer,
                ),
              )}
            >
              {accessCase.parties.employer}
            </FilterLink>
          </dd>
        </OutcomeDetails>
      }
    />
  );
}
