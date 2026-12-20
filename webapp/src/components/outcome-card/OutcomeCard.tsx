import { ExternalLinkIcon } from "@radix-ui/react-icons";
import dayjs from "dayjs";
import Link from "next/link";
import { Fragment, ReactNode } from "react";
import { Timeline } from "@/components/timeline/timeline";
import { badgeVariants } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { tabLabels } from "@/lib/outcome-tabs";
import { LabelledValue, OutcomeEvent, OutcomeType } from "@/lib/types";
import { cn, getStateCategory } from "@/lib/utils";
import DebugView from "./DebugView";
import DecisionTimelineItem from "./DecisionTimelineItem";

// The shell shared by both kinds' cards: header (title, CAC link), timeline,
// a details list supplied by the kind, and the debug view.

type OutcomeCardProps = {
  title: string;
  /** Where the title links: the search page filtered to this outcome. */
  titleHref: string;
  /** A label shown straight after the title (the outcome type, on All). */
  /** On All: the card's outcome type, as a badge after the title. */
  badge?: OutcomeType;
  cacUrl: string;
  cacLinkLabel: string;
  lastUpdated: string;
  timelineId: string;
  events: OutcomeEvent[];
  /** The kind's details, usually an `OutcomeDetails` list. */
  details: ReactNode;
  /** Shown as JSON when set (`?debug=1`). */
  debugData?: object;
};

export function OutcomeCard({
  title,
  titleHref,
  badge,
  cacUrl,
  cacLinkLabel,
  lastUpdated,
  timelineId,
  events,
  details,
  debugData,
}: OutcomeCardProps) {
  return (
    <Card>
      <CardHeader className="space-y-0 space-x-3 flex flex-row items-center justify-between mb-2">
        <Link href={titleHref} prefetch={false} className="group min-w-0">
          <CardTitle className="text-md xs:text-xl group-hover:underline">
            {badge ? <TitleWithBadge title={title} badge={badge} /> : title}
          </CardTitle>
        </Link>
        <Link
          aria-label={cacLinkLabel}
          href={cacUrl}
          target="_blank"
          className="shrink-0 self-start size-6 xs:size-auto p-0 xs:m-1 flex flex-row items-center justify-center text-nowrap xs:space-x-2 rounded-full border xs:px-2.5 xs:py-0.5 text-xs border-transparent bg-slate-200 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 hover:bg-slate-300"
        >
          <span className="hidden xs:inline">
            Last published:&nbsp;
            <time className="hidden xs:inline" dateTime={lastUpdated}>
              {dayjs(lastUpdated).format("D MMMM YYYY")}
            </time>
          </span>
          <ExternalLinkIcon className="size-3" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col p-3 md:p-5 md:pt-2.5 md:flex-row sm:space-x-4 w-full">
        <Timeline className="md:w-1/2">
          {events.map((e) => (
            <DecisionTimelineItem
              key={e.type.value}
              event={e}
              timelineId={timelineId}
            />
          ))}
        </Timeline>
        {details}
      </CardContent>
      {debugData ? <DebugView data={debugData} /> : null}
    </Card>
  );
}

/** The badge stays on the line of the title's last word when the title wraps. */
function TitleWithBadge({
  title,
  badge,
}: {
  title: string;
  badge: OutcomeType;
}) {
  const lastSpace = title.lastIndexOf(" ");
  return (
    <>
      {title.slice(0, lastSpace + 1)}
      <span className="whitespace-nowrap">
        {title.slice(lastSpace + 1)}
        <span
          className={cn(
            badgeVariants({ variant: "outline" }),
            // Matches the "Last published" badge
            "relative -top-0.5 ml-2 align-middle border-transparent bg-slate-200 font-normal",
          )}
        >
          {tabLabels[badge]}
        </span>
      </span>
    </>
  );
}

export function OutcomeDetails({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-[minmax(160px,_1fr)_auto] lg:grid-cols-[160px_minmax(auto,_100%)] auto-rows-min items-baseline",
        "xs:gap-x-2 md:gap-x-4 xs:gap-y-0.5 lg:gap-y-3",
        "[&>dt]:font-medium [&>dt]:col-start-1 [&>dd]:col-start-1 lg:[&>dd]:col-start-2 max-lg:[&>dt]:mt-2.5",
        className,
      )}
    >
      {children}
    </dl>
  );
}

const filterLinkClass =
  "text-primary underline underline-offset-4 hover:font-medium";

/** A link that filters the search page by the value it shows. */
export function FilterLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} prefetch={false} className={filterLinkClass}>
      {children}
    </Link>
  );
}

export function UnionLinks({
  unions,
  hrefFor,
}: {
  unions: string[];
  /** The search page filtered to this union. */
  hrefFor: (union: string) => string;
}) {
  return unions.map((unionName, i) => (
    <Fragment key={unionName}>
      <FilterLink href={hrefFor(unionName)}>{unionName}</FilterLink>
      {i !== unions.length - 1 ? ", " : null}
    </Fragment>
  ));
}

const classForState = (state: LabelledValue<string>): string => {
  switch (getStateCategory(state.value)) {
    case "withdrawn":
      return "bg-slate-200";
    case "pending":
      return "bg-amber-200";
    case "successful":
      return "bg-green-300";
    case "unsuccessful":
      return "bg-red-300";
    default:
      return "bg-slate-200";
  }
};

/** An outcome's status, coloured by its category (pending, successful, ...). */
export function StateBadge({ state }: { state: LabelledValue<string> }) {
  return (
    <span
      className={cn(
        "rounded-md px-2.5 py-0.5 inline-block overflow-hidden align-top text-ellipsis max-w-full",
        classForState(state),
      )}
    >
      {state.label}
    </span>
  );
}
