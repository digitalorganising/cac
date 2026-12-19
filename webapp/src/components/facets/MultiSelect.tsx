"use client";

import React from "react";
import { useAppQueryState } from "@/lib/app-query-state";
import type { AccessMultiSelectFacet } from "@/lib/queries/access";
import type { RecognitionMultiSelectFacet } from "@/lib/queries/recognition";
import { cn } from "@/lib/utils";
import { AccordionContent, AccordionItem } from "../ui/accordion";
import { LabelledCheckbox } from "../ui/checkbox";
import MultiSelect from "../ui/multi-select";
import { AccordionFilter } from "./common";

/** Shared by recognition and access facets. */
type MultiSelectFacet = RecognitionMultiSelectFacet | AccessMultiSelectFacet;

type Props = Omit<
  React.ComponentProps<typeof MultiSelect>,
  "selected" | "onSelect" | "name"
> & { name: MultiSelectFacet; className?: string };

export function MultiSelectDesktop(props: Props) {
  const [selected, setSelected] = useAppQueryState(props.name);

  const handleSelect = (value: string, checked: boolean) => {
    if (checked) {
      setSelected((s) => [...s, value]);
    } else {
      setSelected((s) => s.filter((v) => v !== value));
    }
  };

  return (
    <MultiSelect
      {...props}
      selected={new Set(selected ?? [])}
      onSelect={handleSelect}
      onClearAll={() => setSelected(null)}
    />
  );
}

export function MultiSelectMobile({
  label,
  options,
  className,
  name,
}: {
  label: string;
  name: MultiSelectFacet;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const [selected, setSelected] = useAppQueryState(name);

  const handleSelect = (value: string, checked: boolean) => {
    if (checked) {
      setSelected((s) => [...s, value]);
    } else {
      setSelected((s) => s.filter((v) => v !== value));
    }
  };

  return (
    <AccordionItem value={name}>
      <AccordionFilter
        label={label}
        count={selected?.length}
        onClear={() => setSelected(null)}
      />
      <AccordionContent>
        <div className={cn("flex flex-col gap-2", className)}>
          {options.map((option) => (
            <LabelledCheckbox
              key={option.value}
              id={option.value}
              label={option.label}
              checked={selected?.includes(option.value as any)}
              onCheckedChange={(newChecked) =>
                handleSelect(
                  option.value,
                  newChecked === "indeterminate" ? false : newChecked,
                )
              }
            />
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
