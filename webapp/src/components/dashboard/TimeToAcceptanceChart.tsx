"use client";

import { Bar, BarChart, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { TimeToAcceptanceData } from "@/lib/queries/dashboard";
import { CHART_MARGIN } from "./DashboardCard";
import { stateChartConfig } from "./state-colors";

type Props = {
  data: TimeToAcceptanceData;
};

const chartConfig: ChartConfig = {
  accepted: { ...stateChartConfig.successful, label: "Accepted" },
  rejected: { ...stateChartConfig.unsuccessful, label: "Rejected" },
};

export default function TimeToAcceptanceChart({ data }: Props) {
  return (
    <ChartContainer config={chartConfig} className="h-[400px] w-full">
      <BarChart data={data} margin={CHART_MARGIN}>
        <XAxis
          dataKey="timeRange"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          type="number"
          domain={[0, 52]}
          tickCount={20}
          label={{
            value: "Weeks",
            position: "insideBottom",
            offset: -10,
            style: { textAnchor: "middle" },
          }}
        />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const timeRange = payload?.[0]?.payload?.timeRange;
                return timeRange
                  ? `${timeRange}-${Number(timeRange) + 1} weeks`
                  : "";
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="accepted" stackId="a" fill="var(--color-accepted)" />
        <Bar dataKey="rejected" stackId="a" fill="var(--color-rejected)" />
      </BarChart>
    </ChartContainer>
  );
}
