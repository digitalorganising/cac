import { AverageDurations } from "@/lib/queries/dashboard";
import { DurationCard } from "./StatCards";
import { stateTextColors } from "./state-colors";

type Props = {
  data?: AverageDurations;
};

export default function AverageDurationCards({ data }: Props) {
  return (
    <>
      <DurationCard
        title="Avg. Time to Success"
        duration={data?.successful}
        colorClass={stateTextColors.successful}
      />
      <DurationCard
        title="Avg. Time to Failure"
        duration={data?.unsuccessful}
        colorClass={stateTextColors.unsuccessful}
      />
      <DurationCard
        title="Avg. Duration (Pending)"
        duration={data?.pending}
        colorClass={stateTextColors.pending}
      />
      <DurationCard
        title="Avg. Time to Withdrawal"
        duration={data?.withdrawn}
        colorClass={stateTextColors.withdrawn}
      />
    </>
  );
}
