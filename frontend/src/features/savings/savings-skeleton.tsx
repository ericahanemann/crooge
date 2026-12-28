import { Skeleton } from "@/components/ui/skeleton";

/** Stands in for both views of the savings page: a card with a big number, then more cards. */
export function SavingsSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-5 w-48" />
      <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-12 w-52" />
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5"
          >
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}
