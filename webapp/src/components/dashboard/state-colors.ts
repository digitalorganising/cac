import type { StateCategory } from "@/components/timeline/types";
import type { ChartConfig } from "@/components/ui/chart";

/** One colour per outcome state category, used by every dashboard chart and card. */
export const stateChartConfig = {
  successful: {
    label: "Successful",
    color: "hsl(142, 76%, 36%)",
  },
  unsuccessful: {
    label: "Unsuccessful",
    color: "hsl(0, 84%, 60%)",
  },
  pending: {
    label: "Pending",
    color: "hsl(38, 92%, 50%)",
  },
  withdrawn: {
    label: "Withdrawn",
    color: "hsl(215, 16%, 47%)",
  },
} satisfies Record<StateCategory, ChartConfig[string]>;

/** The same colours as Tailwind text classes, for the stat cards. */
export const stateTextColors: Record<StateCategory, string> = {
  successful: "text-green-600 dark:text-green-500",
  unsuccessful: "text-red-600 dark:text-red-500",
  pending: "text-amber-600 dark:text-amber-500",
  withdrawn: "text-slate-600 dark:text-slate-400",
};
