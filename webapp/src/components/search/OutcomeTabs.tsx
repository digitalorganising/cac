"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MouseEvent, useOptimistic, useTransition } from "react";
import { tabsListClassName, tabsTriggerClassName } from "@/components/ui/tabs";
import { type OutcomeTab, outcomeTabs, tabLabels } from "@/lib/outcome-tabs";
import { cn } from "@/lib/utils";

type Props = {
  active: OutcomeTab;
  /** Each tab's URL; switching tabs is navigation. */
  hrefs: Record<OutcomeTab, string>;
  /** Left out until a page has reported them. */
  counts?: Record<OutcomeTab, number>;
  /** The counts are from an earlier search, shown until this one's arrive. */
  stale?: boolean;
};

// Modified or non-primary clicks keep the browser's own link behaviour (new tab, etc.)
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

/**
 * All · Recognition · Access, always as wide as the search form below it. Each tab is a
 * page, so these are navigation links styled as shadcn tabs, not ARIA tabs. A clicked tab
 * shows as active straight away, while its page loads.
 */
export default function OutcomeTabs({
  active,
  hrefs,
  counts,
  stale = false,
}: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Holds the clicked tab until the navigation's transition completes, then follows `active`
  const [shown, setShown] = useOptimistic(active);

  const navigate = (tab: OutcomeTab) => (event: MouseEvent) => {
    if (!isPlainClick(event)) {
      return;
    }
    event.preventDefault();
    startTransition(() => {
      setShown(tab);
      router.push(hrefs[tab]);
    });
  };

  return (
    <nav
      aria-label="Outcome type"
      className={cn(tabsListClassName, "grid w-full h-auto grid-cols-3")}
    >
      {outcomeTabs.map((tab) => (
        <Link
          key={tab}
          href={hrefs[tab]}
          onClick={navigate(tab)}
          aria-current={tab === shown ? "page" : undefined}
          data-state={tab === shown ? "active" : "inactive"}
          className={cn(
            tabsTriggerClassName,
            "flex flex-col xs:flex-row xs:items-baseline xs:gap-1.5",
          )}
        >
          {tabLabels[tab]}
          <span
            className={cn(
              "text-xs text-muted-foreground tabular-nums min-h-4 transition-opacity",
              stale && "opacity-40",
            )}
          >
            {counts?.[tab]}
          </span>
        </Link>
      ))}
    </nav>
  );
}
