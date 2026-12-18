"use client";

import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { accessPath } from "@/lib/search-params";
import SearchInputs from "./SearchInputs";

type SearchSection = {
  title: string;
  /** The search page the form submits to (and the title links to). */
  path: string;
  placeholder: string;
  submitLabel: string;
};

const outcomesSection: SearchSection = {
  title: "CAC Outcomes",
  path: "/",
  placeholder: "Search outcomes...",
  submitLabel: "Search outcomes",
};

const accessSection: SearchSection = {
  title: "CAC Access",
  path: accessPath,
  placeholder: "Search access cases...",
  submitLabel: "Search cases",
};

const sectionFor = (pathname: string): SearchSection =>
  pathname === accessPath || pathname.startsWith(`${accessPath}/`)
    ? accessSection
    : outcomesSection;

/** The page title and search form; searches stay within the current section. */
export default function SearchHeader() {
  const section = sectionFor(usePathname());
  return (
    <>
      <h1 className="text-5xl font-extrabold text-center">
        <Link href={section.path}>{section.title}</Link>
      </h1>
      <Form
        key={section.path}
        action={section.path}
        className="mt-8 xs:mt-12 max-w-2xl mx-auto"
        id="outcomes-search-form"
      >
        <div className="flex flex-col max-xs:space-y-2 xs:flex-row xs:space-x-2 ">
          <SearchInputs
            placeholder={section.placeholder}
            submitLabel={section.submitLabel}
          />
        </div>
      </Form>
    </>
  );
}
