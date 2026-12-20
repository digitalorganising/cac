import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { formatSecondsDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import { Skeleton } from "../ui/skeleton";

/** A big number or duration over its title; skeleton while `children` is undefined. */
function StatCard({
  title,
  children,
  className,
  cardClassName,
}: {
  title: string;
  children?: React.ReactNode;
  /** For the number or duration */
  className: string;
  cardClassName?: string;
}) {
  return (
    <Card className={cn("group-hover:shadow-sm h-full", cardClassName)}>
      <CardContent className="py-4 xs:py-6 h-full">
        <div className="flex flex-col items-center justify-center space-y-1 xs:space-y-2 h-full">
          <div className={cn("font-extrabold", className)}>
            {children ?? <Skeleton className="w-full h-10" />}
          </div>
          <div className="text-xs xs:text-sm font-medium text-muted-foreground text-center">
            {title}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function CountCard({
  title,
  count,
  colorClass,
  href,
}: {
  title: string;
  count?: number;
  colorClass: string;
  href: string;
}) {
  return (
    <Link href={href} className="group">
      <StatCard
        title={title}
        className={cn("text-4xl sm:text-5xl", colorClass)}
      >
        {count?.toLocaleString()}
      </StatCard>
    </Link>
  );
}

export function DurationCard({
  title,
  duration,
  colorClass,
  className,
}: {
  title: string;
  /** Seconds */
  duration?: number;
  colorClass: string;
  /** For the card, e.g. its grid placement */
  className?: string;
}) {
  return (
    <StatCard
      title={title}
      className={cn("text-2xl sm:text-3xl", colorClass)}
      cardClassName={className}
    >
      {duration !== undefined ? formatSecondsDuration(duration) : undefined}
    </StatCard>
  );
}
