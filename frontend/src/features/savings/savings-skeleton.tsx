import { Skeleton } from "@/components/ui/skeleton";
import { EnvelopeGrid } from "./envelope-grid";

/** Stands in for both views of the savings page: a card with a big number, then more cards. */
export function SavingsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-12 w-52" />
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <EnvelopeGrid>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5"
          >
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-40" />
          </div>
        ))}
      </EnvelopeGrid>
    </div>
  );
}
