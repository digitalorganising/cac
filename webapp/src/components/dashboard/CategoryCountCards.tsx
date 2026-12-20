import { CategoryCounts } from "@/lib/queries/dashboard";
import { recognitionUrl } from "@/lib/search-params";
import { CountCard } from "./StatCards";
import { stateTextColors } from "./state-colors";

type Props = {
  data?: CategoryCounts;
  unions?: string[];
};

export default function CategoryCountCards({ data, unions = [] }: Props) {
  const unionParams = unions.length > 0 ? { "parties.unions": unions } : {};

  return (
    <>
      <CountCard
        title="Successful"
        count={data?.successful}
        colorClass={stateTextColors.successful}
        href={recognitionUrl({
          state: ["recognized", "method_agreed"],
          ...unionParams,
        })}
      />
      <CountCard
        title="Unsuccessful"
        count={data?.unsuccessful}
        colorClass={stateTextColors.unsuccessful}
        href={recognitionUrl({
          state: ["application_rejected", "not_recognized"],
          ...unionParams,
        })}
      />
      <CountCard
        title="Pending"
        count={data?.pending}
        colorClass={stateTextColors.pending}
        href={recognitionUrl({
          state: [
            "pending_recognition_decision",
            "pending_application_decision",
          ],
          ...unionParams,
        })}
      />
      <CountCard
        title="Withdrawn"
        count={data?.withdrawn}
        colorClass={stateTextColors.withdrawn}
        href={recognitionUrl({
          state: ["withdrawn"],
          ...unionParams,
        })}
      />
    </>
  );
}
