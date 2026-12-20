"use client";

import { usePathname } from "next/navigation";
import OutcomeTabs from "@/components/search/OutcomeTabs";

const dashboardTabs = ["recognition", "access"] as const;
type DashboardTab = (typeof dashboardTabs)[number];

const hrefs: Record<DashboardTab, string> = {
  recognition: "/dashboard",
  access: "/dashboard/access",
};

/** Recognition · Access: one dashboard page per kind of outcome, with no All tab. */
export default function DashboardTabs() {
  const pathname = usePathname();
  const active: DashboardTab = pathname.startsWith(hrefs.access)
    ? "access"
    : "recognition";
  return (
    <div className="mt-8 max-w-2xl mx-auto">
      <OutcomeTabs active={active} tabs={dashboardTabs} hrefs={hrefs} />
    </div>
  );
}
