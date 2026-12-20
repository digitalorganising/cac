"use client";

import { useMemo } from "react";
import { ApplicationsPerUnionData } from "@/lib/queries/dashboard";
import { transformApplicationsPerUnionToPer1000Members } from "@/lib/transform-union-data";
import ApplicationsPerUnionChart from "./ApplicationsPerUnionChart";

type Props = {
  data: ApplicationsPerUnionData;
};

export default function ApplicationsPerUnionPer1000MembersChart({
  data,
}: Props) {
  const per1000 = useMemo(
    () => transformApplicationsPerUnionToPer1000Members(data),
    [data],
  );
  return (
    <ApplicationsPerUnionChart
      data={per1000}
      yAxisLabel="Applications per 1000 members"
    />
  );
}
