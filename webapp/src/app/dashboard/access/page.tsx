import { connection } from "next/server";
import { Suspense } from "react";
import AccessSummaryCardsClient from "@/components/dashboard/AccessSummaryCards";
import {
  AccessSummaryCards,
  ApplicationsPerUnionPanel,
  ApplicationsReceivedPerMonthPanel,
} from "@/components/dashboard/dashboard-charts";
import { getAccessDashboardData } from "@/lib/queries/dashboard";

export const metadata = {
  title: "Access dashboard",
};

export default function AccessDashboard() {
  // Fetched per request rather than at build time; awaited below Suspense boundaries
  const dashboardDataPromise = connection().then(getAccessDashboardData);

  return (
    <div className="mt-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-6">
        <Suspense fallback={<AccessSummaryCardsClient data={undefined} />}>
          <AccessSummaryCards promise={dashboardDataPromise} />
        </Suspense>
      </div>
      <div className="mt-3 md:mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
        <ApplicationsPerUnionPanel
          promise={dashboardDataPromise}
          description="Breakdown of access applications by union; none has been decided yet, so all are pending"
        />
        <ApplicationsReceivedPerMonthPanel
          promise={dashboardDataPromise}
          description="Number of access applications received per month since they were first published"
        />
      </div>
    </div>
  );
}
