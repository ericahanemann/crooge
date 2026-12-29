import { Skeleton } from "@/components/ui/skeleton";
import { EnvelopeGrid } from "./envelope-grid";

/** Stands in for the list of envelopes. */
export function SavingsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-12 w-52" />
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <div className="rounded-xl border border-border bg-card p-5">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-2 h-5 w-72 max-w-full" />
        <Skeleton className="mt-3 h-[180px] w-full" />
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

/** Stands in for one envelope: its card, with the history beside it. */
export function EnvelopeSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-8 w-44" />
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-5">
        <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-12 w-52" />
          <Skeleton className="h-5 w-64 max-w-full" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
        <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-8 w-32" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
