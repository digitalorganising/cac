import SearchHeader from "@/components/SearchHeader";
import DashboardTabs from "@/components/dashboard/DashboardTabs";

/** Rendered once, so the header and tabs stay mounted when switching tabs. */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SearchHeader />
      <DashboardTabs />
      {children}
    </>
  );
}
