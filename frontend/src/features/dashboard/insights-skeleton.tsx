import { Skeleton } from "@/components/ui/skeleton";
import { InsightsGrid } from "./insights-grid";

/** Stands in for the cards, all of them, since nobody knows yet which ones there are. */
export function InsightsSkeleton() {
  const figure = <Skeleton className="h-9 w-40 max-w-full" />;
  return (
    <InsightsGrid
      cards={{
        emergencyFund: <CardSkeleton>{figure}</CardSkeleton>,
        bestCard: <CardSkeleton>{figure}</CardSkeleton>,
        offUsual: (
          <CardSkeleton>
            <Rows count={3} className="h-8" />
          </CardSkeleton>
        ),
        recurring: (
          <CardSkeleton>
            <Rows count={5} className="h-8" />
          </CardSkeleton>
        ),
        monthYield: <CardSkeleton>{figure}</CardSkeleton>,
        smallPurchases: <CardSkeleton>{figure}</CardSkeleton>,
      }}
    />
  );
}

function CardSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-37 flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <Skeleton className="h-8 w-32" />
      </div>
      {children}
    </div>
  );
}

function Rows({ count, className }: { count: number; className: string }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they're all the same
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}
