import { getAccessState } from "@/lib/access";
import { employerFilter } from "@/lib/company";
import type { OutcomeHrefs } from "@/lib/outcome-hrefs";
import { AccessOutcome, OutcomeType } from "@/lib/types";
import {
  FilterLink,
  OutcomeCard,
  OutcomeDetails,
  StateBadge,
  UnionLinks,
} from "./OutcomeCard";

type Props = {
  outcome: AccessOutcome;
  hrefs: OutcomeHrefs;
  /** A label shown after the title (the outcome type, on All). */
  badge?: OutcomeType;
  showDebugView?: boolean;
};

export default function AccessCard({
  outcome,
  hrefs,
  badge,
  showDebugView = false,
}: Props) {
  return (
    <OutcomeCard
      title={outcome.title}
      titleHref={hrefs.reference(outcome.reference)}
      badge={badge}
      cacUrl={outcome.cacUrl}
      cacLinkLabel="View this outcome on gov.uk"
      lastUpdated={outcome.lastUpdated}
      timelineId={outcome.reference}
      events={outcome.events}
      debugData={showDebugView ? outcome : undefined}
      details={
        <OutcomeDetails className="md:w-1/2">
          <dt>Status</dt>
          <dd className="whitespace-nowrap">
            <StateBadge state={getAccessState()} />
          </dd>

          <dt>Union</dt>
          <dd>
            <UnionLinks
              unions={outcome.parties.unions}
              hrefFor={(union) => hrefs.filter("parties.unions", union)}
            />
          </dd>

          <dt>Employer</dt>
          <dd>
            <FilterLink
              href={hrefs.filter(...employerFilter(outcome.parties.employer))}
            >
              {outcome.parties.employer.name}
            </FilterLink>
          </dd>
        </OutcomeDetails>
      }
    />
  );
}
