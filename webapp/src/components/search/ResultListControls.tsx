"use client";

import { parseAsStringLiteral } from "nuqs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNavigatingQueryState } from "@/lib/app-query-state";
import { type SortKey, type SortOrder } from "@/lib/search-params";

export type SortOption = {
  value: `${SortKey}-${SortOrder}`;
  label: string;
};

export const recognitionSortOptions: SortOption[] = [
  { value: "relevance-desc", label: "Relevance" },
  {
    value: "bargainingUnitSize-desc",
    label: "Bargaining unit size (largest to smallest)",
  },
  {
    value: "bargainingUnitSize-asc",
    label: "Bargaining unit size (smallest to largest)",
  },
  { value: "lastEvent-desc", label: "Last updated (newest to oldest)" },
  { value: "lastEvent-asc", label: "Last updated (oldest to newest)" },
  {
    value: "applicationDate-desc",
    label: "Application date (newest to oldest)",
  },
  {
    value: "applicationDate-asc",
    label: "Application date (oldest to newest)",
  },
  {
    value: "concludedDate-desc",
    label: "Date of conclusion (newest to oldest)",
  },
  {
    value: "concludedDate-asc",
    label: "Date of conclusion (oldest to newest)",
  },
];

type Props = {
  nResults: number;
  hasQuery?: boolean;
  sortOptions?: SortOption[];
  /** What the results are ordered by when there is no query and no sort chosen. */
  defaultSortLabel?: string;
  children?: React.ReactNode;
};

export default function ResultListControls({
  nResults,
  hasQuery,
  sortOptions = recognitionSortOptions,
  defaultSortLabel = "Last updated (newest to oldest)",
  children,
}: Props) {
  // Parsed with this page's own sort options, so only those can be written
  const [, setSort] = useNavigatingQueryState(
    "sort",
    parseAsStringLiteral(sortOptions.map(({ value }) => value)),
  );

  return (
    <div className="flex justify-center items-center md:justify-end pl-2">
      <div className="mr-auto">
        <strong className="font-bold">{nResults}</strong>{" "}
        {nResults === 1 ? "result" : "results"}
      </div>

      <Select
        form="outcomes-search-form"
        name="sort"
        onValueChange={(value) => {
          const option = sortOptions.find((o) => o.value === value);
          setSort(
            !option || option.value === "relevance-desc" ? null : option.value,
          );
        }}
      >
        <SelectTrigger className="w-[180px]" aria-label="Sort results">
          <SelectValue
            placeholder={hasQuery ? "Relevance" : defaultSortLabel}
          />
        </SelectTrigger>
        <SelectContent>
          {sortOptions.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {children}
    </div>
  );
}
