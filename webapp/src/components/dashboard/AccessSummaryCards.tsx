import { AccessSummary } from "@/lib/queries/dashboard";
import { accessUrl } from "@/lib/search-params";
import { CountCard, DurationCard } from "./StatCards";
import { stateTextColors } from "./state-colors";

type Props = {
  data?: AccessSummary;
};

/** Access outcomes have no decisions yet, so pending is as far as the breakdown goes. */
export default function AccessSummaryCards({ data }: Props) {
  return (
    <>
      <CountCard
        title="Applications"
        count={data?.applications}
        colorClass="text-foreground"
        href={accessUrl({})}
      />
      <CountCard
        title="Pending"
        count={data?.pending}
        colorClass={stateTextColors.pending}
        href={accessUrl({})}
      />
      <DurationCard
        title="Avg. Duration (Pending)"
        duration={data?.averagePendingDuration}
        colorClass={stateTextColors.pending}
        className="col-span-2 md:col-span-1"
      />
    </>
  );
}
