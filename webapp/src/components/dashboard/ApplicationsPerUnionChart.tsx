"use client";

import { Bar, BarChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { sortAndTruncateApplicationsPerUnion } from "@/lib/transform-union-data";
import { CHART_MARGIN } from "./DashboardCard";
import { stateChartConfig } from "./state-colors";

/** A union and its number of applications in each state category it has. */
export type UnionRow = { union: string } & Partial<
  Record<keyof typeof stateChartConfig, number>
>;

type Props = {
  data: UnionRow[];
  yAxisLabel?: string;
};

// Incredibly lazy but also incredibly pragmatic
const shortNames: Record<string, string> = {
  "United Voices of the World": "UVW",
  "Unite the Union": "Unite",
  "Equality for Workers Union": "EFWU",
  "AEGIS the Union": "Aegis",
};

// Stacked bottom to top: withdrawn, pending, unsuccessful, successful
const stackOrder = (
  Object.keys(stateChartConfig) as (keyof typeof stateChartConfig)[]
).reverse();

/** Stacked bars per union, one segment per state category present in the data. */
export default function ApplicationsPerUnionChart({ data, yAxisLabel }: Props) {
  const rows = sortAndTruncateApplicationsPerUnion(data, 15).map((row) => ({
    ...row,
    union: shortNames[row.union] ?? row.union,
  }));
  const series = stackOrder.filter((key) =>
    data.some((row) => row[key] !== undefined),
  );
  return (
    <ChartContainer
      config={stateChartConfig}
      className="h-[400px] w-full text-[0.675rem] xs:text-xs"
    >
      <BarChart data={rows} margin={CHART_MARGIN}>
        <XAxis
          dataKey="union"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          angle={-45}
          textAnchor="end"
          height={70}
          interval={0}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          label={
            yAxisLabel
              ? { value: yAxisLabel, angle: -90, position: "insideLeft" }
              : undefined
          }
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent className="flex-wrap" />} />
        {series.map((key, i) => (
          <Bar
            key={key}
            dataKey={key}
            stackId="a"
            fill={`var(--color-${key})`}
            radius={i === series.length - 1 ? [2, 2, 0, 0] : [0, 0, 0, 0]}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
