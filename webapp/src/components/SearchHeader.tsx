import Form from "next/form";
import Link from "next/link";
import { ReactNode } from "react";
import { type OutcomeTab, searchPlaceholders } from "@/lib/outcome-tabs";
import { accessPath, outcomesPath, recognitionPath } from "@/lib/search-params";
import SearchInputs from "./SearchInputs";

const tabPaths: Record<OutcomeTab, string> = {
  all: outcomesPath,
  recognition: recognitionPath,
  access: accessPath,
};

type Props = {
  /** The search page showing this header; without one there are no tabs. */
  tab?: OutcomeTab;
  /** Rendered directly above the form, at the form's width. */
  tabs?: ReactNode;
};

/** The page title, the tabs and the search form, which submits to the current tab. */
export default function SearchHeader({ tab, tabs }: Props) {
  const wording = tab ?? "all";
  return (
    <>
      <h1 className="text-5xl font-extrabold text-center">
        <Link href={outcomesPath}>CAC Outcomes</Link>
      </h1>
      <div className="my-8 xs:my-12 max-w-2xl mx-auto space-y-2">
        {tabs}
        <Form
          key={wording}
          action={tabPaths[wording]}
          id="outcomes-search-form"
        >
          <div className="flex flex-col max-xs:space-y-2 xs:flex-row xs:space-x-2 ">
            <SearchInputs
              placeholder={searchPlaceholders[wording]}
              submitLabel="Search outcomes"
            />
          </div>
        </Form>
      </div>
    </>
  );
}
