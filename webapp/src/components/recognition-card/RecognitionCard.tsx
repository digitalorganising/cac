import dayjs from "dayjs";
import { io } from "next/cache";
import { Suspense } from "react";
import {
  OutcomeCard,
  OutcomeDetails,
  StateBadge,
  UnionLinks,
} from "@/components/outcome-card/OutcomeCard";
import BallotResults from "@/components/recognition-card/BallotResults";
import EmployerDetails from "@/components/recognition-card/EmployerDetails";
import { formatDuration } from "@/lib/duration";
import type { RecognitionHrefs } from "@/lib/outcome-hrefs";
import { OutcomeType, RecognitionOutcome } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  outcome: RecognitionOutcome;
  hrefs: RecognitionHrefs;
  /** A label shown after the title (the outcome type, on All). */
  badge?: OutcomeType;
  className?: string;
  showDebugView?: boolean;
};

const isEra2025 = ({ keyDates: { outcomeConcluded } }: RecognitionOutcome) =>
  // Ongoing outcomes are in the new era too.
  // https://www.gov.uk/government/news/new-changes-due-to-the-employment-rights-act-2025
  !outcomeConcluded || dayjs(outcomeConcluded).isAfter(dayjs("2026-04-06"));

/** How long an ongoing outcome has run so far: today's date is read per request. */
const OngoingDuration = async ({
  keyDates,
}: Pick<RecognitionOutcome, "keyDates">) => {
  await io();
  return formatDuration(keyDates);
};

const BargainingUnit = ({
  membership,
  size,
}: Required<RecognitionOutcome>["bargainingUnit"]) => (
  <span
    className={cn(
      "rounded-md inline-block",
      size ? "bg-slate-200" : "bg-orange-200",
      membership ? "pl-2 xs:pl-2.5" : "px-2 xs:px-2.5 py-0.5 xs:py-1",
    )}
  >
    {size ? `${size} workers` : "Size not stated"}
    {membership ? (
      <span
        className={cn(
          "inline-block pr-2 xs:pr-2.5 pl-1 xs:pl-1.5 ml-3 xs:ml-3.5 py-0.5 xs:py-1 bg-slate-300 rounded-r-md relative z-20",
          "after:content-['_'] after:-skew-x-12 xs:after:-skew-x-16 after:origin-top-right after:absolute after:top-0 after:left-0",
          "after:bg-slate-300 after:w-[16px] after:h-full after:-z-10",
        )}
      >
        {membership} union members
      </span>
    ) : null}
  </span>
);

const RecognitionDetails = ({
  outcome,
  hrefs,
  className,
}: Pick<Props, "outcome" | "hrefs" | "className">) => {
  return (
    <OutcomeDetails className={className}>
      <dt>Status</dt>
      <dd className="whitespace-nowrap">
        <StateBadge state={outcome.state} />
      </dd>

      <dt>Duration</dt>
      <dd>
        {outcome.keyDates.outcomeConcluded ? (
          formatDuration(outcome.keyDates)
        ) : (
          <>
            <Suspense>
              <OngoingDuration keyDates={outcome.keyDates} />
            </Suspense>{" "}
            <i className="italic text-muted-foreground">(ongoing)</i>
          </>
        )}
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
        <EmployerDetails
          employer={outcome.parties.employer}
          company={outcome.company}
          employerHref={hrefs.filter(
            "parties.employer",
            outcome.parties.employer,
          )}
          recognitionFilter={hrefs.recognitionFilter}
        />
      </dd>

      {outcome.bargainingUnit ? (
        <>
          <dt>Bargaining unit</dt>
          <dd>
            <BargainingUnit {...outcome.bargainingUnit} />
          </dd>
        </>
      ) : null}

      {outcome.bargainingUnit?.locations &&
      outcome.bargainingUnit.locations.length === 1 ? (
        <>
          <dt>Location</dt>
          <dd>{outcome.bargainingUnit.locations[0]}</dd>
        </>
      ) : outcome.bargainingUnit?.locations &&
        outcome.bargainingUnit.locations.length > 1 ? (
        <>
          <dt>Locations</dt>
          <dd>
            <ul className="list-disc list-inside">
              {outcome.bargainingUnit.locations.map((location) => (
                <li key={location}>{location}</li>
              ))}
            </ul>
          </dd>
        </>
      ) : null}

      {outcome.bargainingUnit?.petitionSignatures ? (
        <>
          <dt>Supporting petition</dt>
          <dd>{outcome.bargainingUnit.petitionSignatures} signatures</dd>
        </>
      ) : null}

      {outcome.ballot ? (
        <>
          <dt>Ballot results:</dt>
          <dd className="col-start-1! col-span-2">
            <BallotResults {...outcome.ballot} era2025={isEra2025(outcome)} />
          </dd>
        </>
      ) : null}
    </OutcomeDetails>
  );
};

const RecognitionCard = ({
  outcome,
  hrefs,
  badge,
  showDebugView = false,
}: Props) => (
  <OutcomeCard
    title={outcome.title}
    titleHref={hrefs.reference(outcome.reference)}
    badge={badge}
    cacUrl={outcome.cacUrl}
    cacLinkLabel="View this outcome on gov.uk"
    lastUpdated={outcome.lastUpdated}
    timelineId={outcome.reference}
    events={outcome.events}
    details={
      <RecognitionDetails
        outcome={outcome}
        hrefs={hrefs}
        className="md:w-1/2"
      />
    }
    debugData={showDebugView ? outcome : undefined}
  />
);

export default RecognitionCard;
