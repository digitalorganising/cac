import { SearchParams } from "nuqs/server";
import { Suspense } from "react";
import SearchHeader from "@/components/SearchHeader";
import AverageDurationCardsClient from "@/components/dashboard/AverageDurationCards";
import CategoryCountCardsClient from "@/components/dashboard/CategoryCountCards";
import DashboardCard from "@/components/dashboard/DashboardCard";
import DashboardUnionFilter from "@/components/dashboard/DashboardUnionFilter";
import {
  ApplicationsPerUnionChart,
  ApplicationsPerUnionPer1000MembersChart,
  ApplicationsReceivedPerMonthChart,
  AverageDurationCards,
  BargainingUnitSizeChart,
  BargainingUnitSizeVsTurnoutChart,
  CategoryCountCards,
  RecognitionToMethodAgreedChart,
  TimeToAcceptanceChart,
  TimeToConclusionChart,
  TopIndustrialSectionsChart,
} from "@/components/dashboard/dashboard-charts";
import {
  type DashboardData,
  getAllDashboardData,
} from "@/lib/queries/dashboard";
import { recognitionSearchParamsCache } from "@/lib/search-params";

export const metadata = {
  title: "Recognition dashboard",
};

export default function Dashboard({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // The union filter comes from the URL, so it is only awaited below Suspense
  // boundaries: links to the dashboard then share one prefetched shell.
  const unions = recognitionSearchParamsCache
    .parse(searchParams)
    .then((params) => params["parties.unions"]);
  const dashboardDataPromise = unions.then((unions) =>
    getAllDashboardData(unions.length > 0 ? { "parties.unions": unions } : {}),
  );

  return (
    <>
      <SearchHeader />
      <p className="mt-8 text-center text-muted-foreground">
        Figures cover recognition outcomes only.
      </p>
      <div className="mt-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
          <Suspense fallback={<CategoryCountCardsClient data={undefined} />}>
            <FilteredCategoryCountCards
              promise={dashboardDataPromise}
              unions={unions}
            />
          </Suspense>
          <Suspense fallback={<AverageDurationCardsClient data={undefined} />}>
            <AverageDurationCards promise={dashboardDataPromise} />
          </Suspense>
        </div>
        <Suspense fallback={<DashboardUnionFilter unions={[]} />}>
          <UnionFilter unions={unions} />
        </Suspense>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
          <Suspense
            fallback={<CrossUnionCharts promise={dashboardDataPromise} />}
          >
            <UnlessFiltered unions={unions}>
              <CrossUnionCharts promise={dashboardDataPromise} />
            </UnlessFiltered>
          </Suspense>
          <DashboardCard
            className="col-span-2"
            title="Applications Received Per Month"
            description="Number of applications received per month over the last 3 years"
          >
            <ApplicationsReceivedPerMonthChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Bargaining Unit Sizes"
            description="Distribution of bargaining unit sizes across different outcome categories"
          >
            <BargainingUnitSizeChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Bargaining Unit Size vs Ballot Turnout"
            description="Relationship between bargaining unit size and ballot turnout percentage"
          >
            <BargainingUnitSizeVsTurnoutChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Time to Conclusion"
            description="Distribution of time taken to reach conclusion, comparing successful and unsuccessful outcomes"
          >
            <TimeToConclusionChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Time to Acceptance"
            description="Distribution of time taken from application to acceptance, split by accepted and rejected decisions"
          >
            <TimeToAcceptanceChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Recognition to method agreed"
            description="Distribution of time between union recognition and declared bargaining method agreed"
          >
            <RecognitionToMethodAgreedChart promise={dashboardDataPromise} />
          </DashboardCard>
          <DashboardCard
            className="col-span-2"
            title="Top industrial sections"
            description="The ten most common industry sections among employers with company data"
          >
            <TopIndustrialSectionsChart promise={dashboardDataPromise} />
          </DashboardCard>
        </div>
      </div>
    </>
  );
}

type Unions = Promise<string[]>;

async function FilteredCategoryCountCards({
  promise,
  unions,
}: {
  promise: Promise<DashboardData>;
  unions: Unions;
}) {
  return <CategoryCountCards promise={promise} unions={await unions} />;
}

async function UnionFilter({ unions }: { unions: Unions }) {
  return <DashboardUnionFilter unions={await unions} />;
}

/** Cross-union comparisons are hidden while a union filter is applied. */
async function UnlessFiltered({
  unions,
  children,
}: {
  unions: Unions;
  children: React.ReactNode;
}) {
  return (await unions).length > 0 ? null : children;
}

function CrossUnionCharts({ promise }: { promise: Promise<DashboardData> }) {
  return (
    <>
      <DashboardCard
        className="col-span-2"
        title="Applications per Union"
        description="Breakdown of applications by union, showing successful, unsuccessful, pending, and withdrawn outcomes"
      >
        <ApplicationsPerUnionChart promise={promise} />
      </DashboardCard>
      <DashboardCard
        className="col-span-2"
        title="Applications by total membership"
        description="Number of applications by each union, normalized by membership size (per 1000 members)."
      >
        <ApplicationsPerUnionPer1000MembersChart promise={promise} />
      </DashboardCard>
    </>
  );
}
