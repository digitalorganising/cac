import { ReactNode } from "react";
import TabbedSearchHeader from "@/components/TabbedSearchHeader";
import { OutcomeCountsProvider } from "@/components/search/OutcomeCounts";

/**
 * All, Recognition and Access share this layout, so the title, tabs and search form stay
 * mounted when switching tabs, and only the page below reloads.
 */
export default function SearchLayout({ children }: { children: ReactNode }) {
  return (
    <OutcomeCountsProvider>
      <TabbedSearchHeader />
      {children}
    </OutcomeCountsProvider>
  );
}
