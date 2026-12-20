"use client";

import { Bar, BarChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { BargainingUnitSizeData } from "@/lib/queries/dashboard";
import { CHART_MARGIN } from "./DashboardCard";
import { stateChartConfig } from "./state-colors";

type Props = {
  data: BargainingUnitSizeData;
};

export default function BargainingUnitSizeChart({ data }: Props) {
  return (
    <ChartContainer config={stateChartConfig} className="h-[400px] w-full">
      <BarChart data={data} margin={CHART_MARGIN}>
        <XAxis
          dataKey="sizeRange"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          type="number"
          domain={[0, 500]}
          tickCount={20}
          interval="equidistantPreserveStart"
        />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(value) =>
                `${value}-${Number(value) + 10} workers`
              }
            />
          }
        />
        <ChartLegend content={<ChartLegendContent className="flex-wrap" />} />
        <Bar dataKey="withdrawn" stackId="a" fill="var(--color-withdrawn)" />
        <Bar dataKey="pending" stackId="a" fill="var(--color-pending)" />
        <Bar
          dataKey="unsuccessful"
          stackId="a"
          fill="var(--color-unsuccessful)"
        />
        <Bar dataKey="successful" stackId="a" fill="var(--color-successful)" />
      </BarChart>
    </ChartContainer>
  );
}
