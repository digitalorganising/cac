import {
  type AccessDashboardData,
  type ApplicationsReceivedPerMonthData,
  type DashboardData,
} from "@/lib/queries/dashboard";
import AccessSummaryCardsClient from "./AccessSummaryCards";
import ApplicationsPerUnionChartClient, {
  type UnionRow,
} from "./ApplicationsPerUnionChart";
import ApplicationsPerUnionPer1000MembersChartClient from "./ApplicationsPerUnionPer1000MembersChart";
import ApplicationsReceivedPerMonthChartClient from "./ApplicationsReceivedPerMonthChart";
import AverageDurationCardsClient from "./AverageDurationCards";
import BargainingUnitSizeChartClient from "./BargainingUnitSizeChart";
import BargainingUnitSizeVsTurnoutChartClient from "./BargainingUnitSizeVsTurnoutChart";
import CategoryCountCardsClient from "./CategoryCountCards";
import DashboardCard from "./DashboardCard";
import RecognitionToMethodAgreedChartClient from "./RecognitionToMethodAgreedChart";
import TimeToAcceptanceChartClient from "./TimeToAcceptanceChart";
import TimeToConclusionChartClient from "./TimeToConclusionChart";
import TopIndustrialSectionsChartClient from "./TopIndustrialSectionsChart";

// Wrapper components that await the promise. Those shared by the recognition and access
// dashboards take any data with the field they chart.
export async function CategoryCountCards({
  promise,
  unions = [],
}: {
  promise: Promise<DashboardData>;
  unions?: string[];
}) {
  const data = await promise;
  return (
    <CategoryCountCardsClient data={data.categoryCounts} unions={unions} />
  );
}

export async function ApplicationsPerUnionChart({
  promise,
}: {
  promise: Promise<{ applicationsPerUnion: UnionRow[] }>;
}) {
  const data = await promise;
  return <ApplicationsPerUnionChartClient data={data.applicationsPerUnion} />;
}

export async function ApplicationsPerUnionPer1000MembersChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return (
    <ApplicationsPerUnionPer1000MembersChartClient
      data={data.applicationsPerUnion}
    />
  );
}

export async function BargainingUnitSizeChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return <BargainingUnitSizeChartClient data={data.bargainingUnitSizes} />;
}

export async function TimeToAcceptanceChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return <TimeToAcceptanceChartClient data={data.timeToAcceptance} />;
}

export async function TimeToConclusionChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return <TimeToConclusionChartClient data={data.timeToConclusion} />;
}

export async function BargainingUnitSizeVsTurnoutChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return (
    <BargainingUnitSizeVsTurnoutChartClient
      data={data.bargainingUnitSizeVsTurnout}
    />
  );
}

export async function AverageDurationCards({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return <AverageDurationCardsClient data={data.averageDurations} />;
}

export async function ApplicationsReceivedPerMonthChart({
  promise,
}: {
  promise: Promise<{
    applicationsReceivedPerMonth: ApplicationsReceivedPerMonthData;
  }>;
}) {
  const data = await promise;
  return (
    <ApplicationsReceivedPerMonthChartClient
      data={data.applicationsReceivedPerMonth}
    />
  );
}

export async function TopIndustrialSectionsChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return <TopIndustrialSectionsChartClient data={data.topIndustrialSections} />;
}

export async function RecognitionToMethodAgreedChart({
  promise,
}: {
  promise: Promise<DashboardData>;
}) {
  const data = await promise;
  return (
    <RecognitionToMethodAgreedChartClient
      data={data.recognitionToMethodAgreed}
    />
  );
}

export async function AccessSummaryCards({
  promise,
}: {
  promise: Promise<AccessDashboardData>;
}) {
  const data = await promise;
  return <AccessSummaryCardsClient data={data.summary} />;
}

// Panels on both dashboards: the same title and chart, described per kind of outcome

export function ApplicationsPerUnionPanel({
  promise,
  description,
}: {
  promise: Promise<{ applicationsPerUnion: UnionRow[] }>;
  description: string;
}) {
  return (
    <DashboardCard
      className="col-span-2"
      title="Applications per Union"
      description={description}
    >
      <ApplicationsPerUnionChart promise={promise} />
    </DashboardCard>
  );
}

export function ApplicationsReceivedPerMonthPanel({
  promise,
  description,
}: {
  promise: Promise<{
    applicationsReceivedPerMonth: ApplicationsReceivedPerMonthData;
  }>;
  description: string;
}) {
  return (
    <DashboardCard
      className="col-span-2"
      title="Applications Received Per Month"
      description={description}
    >
      <ApplicationsReceivedPerMonthChart promise={promise} />
    </DashboardCard>
  );
}
