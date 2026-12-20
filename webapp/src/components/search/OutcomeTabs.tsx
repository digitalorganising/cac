"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MouseEvent, useOptimistic, useTransition } from "react";
import { tabsListClassName, tabsTriggerClassName } from "@/components/ui/tabs";
import { type OutcomeTab, outcomeTabs, tabLabels } from "@/lib/outcome-tabs";
import { cn } from "@/lib/utils";

type Props<Tab extends OutcomeTab> = {
  active: Tab;
  /** The tabs to show, in order; all three by default. */
  tabs?: readonly Tab[];
  /** Each tab's URL; switching tabs is navigation. */
  hrefs: Record<Tab, string>;
  /** Left out until a page has reported them. */
  counts?: Record<Tab, number>;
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

const gridColumns: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
};

/**
 * All · Recognition · Access (or the given subset), as wide as their container. Each tab
 * is a page, so these are navigation links styled as shadcn tabs, not ARIA tabs. A clicked
 * tab shows as active straight away, while its page loads.
 */
export default function OutcomeTabs<Tab extends OutcomeTab>({
  active,
  tabs = outcomeTabs as readonly OutcomeTab[] as readonly Tab[],
  hrefs,
  counts,
  stale = false,
}: Props<Tab>) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Holds the clicked tab until the navigation's transition completes, then follows `active`
  const [shown, setShown] = useOptimistic(active);

  const navigate = (tab: Tab) => (event: MouseEvent) => {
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
      className={cn(
        tabsListClassName,
        "grid w-full h-auto",
        gridColumns[tabs.length],
      )}
    >
      {tabs.map((tab) => (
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
